import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync, getStripeModeAsync } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { withGclidTag, sanitizeAdSource } from "@/lib/google-ads";
import { metaContextFromRequest } from "@/lib/capi";
import { sanitizePushToken } from "@/lib/apns";
import { rateLimited, clientIp } from "@/lib/rate-limit";
import { resolveGiftCardExpiry, generateGiftCardCode } from "@/lib/gift-cards";

export const runtime = "nodejs";

const MIN_CARD_AMOUNT = 10;
const MAX_CARD_AMOUNT = 500;
const MAX_CARDS_PER_ORDER = 10;
const MAX_ORDER_TOTAL = 5000;

type CartItem = {
  amount: number;
  recipientName?: string;
  recipientEmail?: string;
  message?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  if (rateLimited(`giftcard-purchase:${clientIp(req)}`, 20, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }
  const body = await req.json();
  const {
    purchaserName,
    purchaserEmail: rawPurchaserEmail,
    paymentMethod,
    customerId,
    adSource,
  } = body as {
    amount?: number;
    purchaserName: string;
    purchaserEmail: string;
    recipientName?: string;
    recipientEmail?: string;
    message?: string;
    paymentMethod: "stripe" | "sumup" | "intent";
    customerId?: string;
    adSource?: string;
    cards?: CartItem[];
  };

  const purchaserEmail = String(rawPurchaserEmail || "").trim().toLowerCase();

  // Normalize to a cart: the web checkout sends `cards[]`; the iOS app and
  // older clients send a single amount + recipient fields.
  let items: CartItem[];
  if (Array.isArray(body.cards) && body.cards.length > 0) {
    items = (body.cards as CartItem[]).map((c: CartItem) => ({
      amount: Number(c?.amount),
      recipientName: c?.recipientName ? String(c.recipientName).trim() : undefined,
      recipientEmail: c?.recipientEmail ? String(c.recipientEmail).trim().toLowerCase() : undefined,
      message: c?.message ? String(c.message).trim() : undefined,
    }));
  } else {
    items = [{
      amount: Number(body.amount),
      recipientName: body.recipientName ? String(body.recipientName).trim() : undefined,
      recipientEmail: body.recipientEmail ? String(body.recipientEmail).trim().toLowerCase() : undefined,
      message: body.message ? String(body.message).trim() : undefined,
    }];
  }

  if (items.length > MAX_CARDS_PER_ORDER) {
    return NextResponse.json({ error: `You can buy at most ${MAX_CARDS_PER_ORDER} gift cards at once` }, { status: 400 });
  }

  const totalAmount = items.reduce((sum, i) => sum + (Number.isFinite(i.amount) ? i.amount : 0), 0);
  if (totalAmount > MAX_ORDER_TOTAL) {
    return NextResponse.json({ error: `Order total cannot exceed £${MAX_ORDER_TOTAL}` }, { status: 400 });
  }

  for (const item of items) {
    if (!item.amount || item.amount < MIN_CARD_AMOUNT) {
      return NextResponse.json({ error: `Each gift card must be at least £${MIN_CARD_AMOUNT}` }, { status: 400 });
    }
    if (item.amount > MAX_CARD_AMOUNT) {
      return NextResponse.json({ error: `Each gift card cannot exceed £${MAX_CARD_AMOUNT}` }, { status: 400 });
    }
    if (item.recipientEmail && !EMAIL_RE.test(item.recipientEmail)) {
      return NextResponse.json({ error: "Invalid recipient email address" }, { status: 400 });
    }
    if (item.message && item.message.length > 200) {
      return NextResponse.json({ error: "Message must be 200 characters or fewer" }, { status: 400 });
    }
  }

  if (!purchaserName || !purchaserEmail) {
    return NextResponse.json({ error: "Purchaser name and email are required" }, { status: 400 });
  }
  if (!EMAIL_RE.test(purchaserEmail)) {
    return NextResponse.json({ error: "Invalid purchaser email address" }, { status: 400 });
  }

  // One code per card in the order.
  let codes: string[];
  try {
    codes = await Promise.all(items.map(() => generateGiftCardCode()));
  } catch {
    return NextResponse.json({ error: "Failed to generate unique gift card code" }, { status: 500 });
  }

  // Expiry comes from the dashboard-controlled default (site_content
  // gift_card_expiry_date); falls back to 3 months inside the resolver.
  // A config read failure must not silently issue cards with the wrong
  // expiry, so this fails the purchase instead.
  let expiryDate: Date | null;
  try {
    expiryDate = await resolveGiftCardExpiry();
  } catch (e) {
    console.error("Gift card expiry config error:", e);
    return NextResponse.json({ error: "Failed to configure gift card" }, { status: 500 });
  }

  const adSourceTag = withGclidTag(sanitizeAdSource(adSource), body.gclid);
  const deviceToken = sanitizePushToken(body.deviceToken);
  const metaCtx = metaContextFromRequest(req, body);

  // Insert pending card rows. ad_source + device_token are included when the
  // columns exist; retry without them so an older schema never blocks a sale.
  const insertError = await (async () => {
    const rows = items.map((item, i) => ({
      code: codes[i],
      balance: item.amount,
      initial_value: item.amount,
      purchaser_email: purchaserEmail,
      purchaser_name: purchaserName,
      recipient_email: item.recipientEmail || null,
      recipient_name: item.recipientName || null,
      message: item.message || null,
      status: "pending",
      expiry_date: expiryDate ? expiryDate.toISOString() : null,
      customer_id: customerId || null,
    }));
    const withMeta = rows.map((r) => ({ ...r, ad_source: adSourceTag, device_token: deviceToken }));
    const { error } = await supabaseAdmin.from("gift_cards").insert(withMeta);
    if (error && (String(error.message).includes("ad_source") || String(error.message).includes("device_token"))) {
      const { error: retry } = await supabaseAdmin.from("gift_cards").insert(rows);
      return retry;
    }
    return error;
  })();

  if (insertError) {
    console.error("Failed to create gift card records:", insertError);
    return NextResponse.json({ error: "Failed to create gift card" }, { status: 500 });
  }

  // Stamps payment_reference on every pending row for this order so the
  // webhook / success page / confirm endpoint can find the whole batch.
  const stampReference = async (ref: string) => {
    await supabaseAdmin
      .from("gift_cards")
      .update({ payment_reference: ref })
      .in("code", codes)
      .eq("status", "pending");
  };

  const orderLabel = items.length > 1 ? `Gift Cards ×${items.length}` : "Gift Card";
  const totalStr = `£${totalAmount.toFixed(2)}`;

  // Create Stripe checkout session
  if (paymentMethod === "stripe") {
    const stripe = await getStripeAsync();
    if (!stripe) {
      return NextResponse.json({ error: "Stripe is not configured" }, { status: 500 });
    }

    const origin = req.nextUrl.origin;

    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: "gbp",
              product_data: {
                name: `Slime Studio ${orderLabel}`,
                description: `${totalStr} in gift cards${items.length > 1 ? ` (${items.length} cards)` : items[0].recipientName ? ` for ${items[0].recipientName}` : ""}`,
              },
              unit_amount: Math.round(totalAmount * 100),
            },
            quantity: 1,
          },
        ],
        success_url: `${origin}/gift-card/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/gift-card?cancelled=true`,
        customer_email: purchaserEmail,
        payment_intent_data: {
          description: `${orderLabel} — ${totalStr} — ${codes.join(",")}`,
          metadata: { type: "gift_card", gift_card_code: codes[0], gift_card_count: String(items.length) },
        },
        metadata: {
          type: "gift_card",
          gift_card_code: codes[0],
          gift_card_codes: codes.join(","),
          gift_card_count: String(items.length),
          amount: String(totalAmount),
          purchaser_name: purchaserName,
          purchaser_email: purchaserEmail,
          fbp: metaCtx.fbp || "",
          fbc: metaCtx.fbc || "",
          cip: metaCtx.clientIp || "",
          cua: metaCtx.userAgent || "",
        },
      });

      await stampReference(session.id);

      return NextResponse.json({ url: session.url, code: codes[0], codes });
    } catch (err) {
      console.error("Gift card checkout error:", err);
      return NextResponse.json({ error: "Failed to create checkout session" }, { status: 500 });
    }
  }

  // SumUp checkout
  if (paymentMethod === "sumup") {
    const sumUpKey = process.env.SUMUP_API_KEY;
    if (!sumUpKey) {
      return NextResponse.json({ error: "SumUp is not configured" }, { status: 500 });
    }

    const checkoutRef = `SLM-GIFT-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    try {
      const res = await fetch("https://api.sumup.com/v0.1/checkouts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sumUpKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: totalAmount,
          currency: "GBP",
          checkout_reference: checkoutRef,
          description: `Slime Studio ${orderLabel} - ${totalStr}`,
          merchant_code: process.env.SUMUP_MERCHANT_CODE,
          redirect_url: `${req.nextUrl.origin}/gift-card/success?ref=${checkoutRef}`,
        }),
      });

      if (!res.ok) {
        const errorText = await res.text();
        console.error("SumUp checkout error:", errorText);
        return NextResponse.json({ error: "Failed to create SumUp checkout" }, { status: 500 });
      }

      const checkoutData = await res.json();

      await stampReference(checkoutRef);

      return NextResponse.json({ url: checkoutData.checkout_url, code: codes[0], codes });
    } catch (err) {
      console.error("SumUp gift card checkout error:", err);
      return NextResponse.json({ error: "Failed to create SumUp checkout" }, { status: 500 });
    }
  }

  // Native in-app payment (iOS PaymentSheet) — returns a PaymentIntent
  // client secret instead of a hosted checkout URL. The pending cards are
  // activated by the stripe webhook or /api/confirm-gift-card.
  if (paymentMethod === "intent") {
    const stripe = await getStripeAsync();
    if (!stripe) {
      return NextResponse.json({ error: "Stripe is not configured" }, { status: 500 });
    }
    const mode = await getStripeModeAsync();

    try {
      const intent = await stripe.paymentIntents.create({
        amount: Math.round(totalAmount * 100),
        currency: "gbp",
        automatic_payment_methods: { enabled: true },
        receipt_email: purchaserEmail,
        description: `${orderLabel} — ${totalStr} — ${codes.join(",")}`,
        metadata: {
          type: "gift_card",
          gift_card_code: codes[0],
          gift_card_count: String(items.length),
          stripeMode: mode,
          deviceToken: deviceToken || "",
        },
      });

      await stampReference(intent.id);

      return NextResponse.json({ clientSecret: intent.client_secret, paymentIntentId: intent.id, code: codes[0], codes, mode });
    } catch (err) {
      console.error("Gift card intent error:", err);
      return NextResponse.json({ error: "Failed to create payment" }, { status: 500 });
    }
  }

  return NextResponse.json({ error: "Invalid payment method" }, { status: 400 });
}
