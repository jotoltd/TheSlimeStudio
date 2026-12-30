import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync, getStripeModeAsync } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { withGclidTag, sanitizeAdSource, sanitizeGclid } from "@/lib/google-ads";
import { metaContextFromRequest, sendCapiEvent } from "@/lib/capi";
import { rateLimited, clientIp } from "@/lib/rate-limit";
import { EBOOK_PRICE, EBOOK_TITLE, ebookGiftCardCover, settleEbookOrder, findEbookOrderByNumber } from "@/lib/ebook";
import { claimShopOrder } from "@/lib/order-settlement";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Embedded Stripe payment for the eBook — creates the pending order and a
// PaymentIntent whose client secret powers the on-page card form
// (components/InlinePayment). SumUp orders still go through hosted checkout.
export async function POST(req: NextRequest) {
  if (rateLimited(`ebook-pi:${clientIp(req)}`, 20, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  const body = await req.json();
  const customerName = String(body.name || "").trim();
  const customerEmail = String(body.email || "").trim().toLowerCase();
  const giftCardCode = typeof body.giftCardCode === "string" && body.giftCardCode.trim()
    ? body.giftCardCode.trim().toUpperCase()
    : null;

  if (!customerName || customerName.length > 120) {
    return NextResponse.json({ error: "Please enter your name" }, { status: 400 });
  }
  if (!EMAIL_RE.test(customerEmail)) {
    return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
  }

  // Gift card cover is computed server-side from the live balance — the
  // client only sends the code.
  let giftCardCover = 0;
  let giftCardApplied: string | null = null;
  if (giftCardCode) {
    const gc = await ebookGiftCardCover(giftCardCode);
    if ("error" in gc) {
      return NextResponse.json({ error: gc.error }, { status: 400 });
    }
    giftCardCover = gc.cover;
    giftCardApplied = gc.code;
  }
  const chargeTotal = Math.max(0, EBOOK_PRICE - giftCardCover);

  const stripe = await getStripeAsync();
  if (!stripe) {
    return NextResponse.json({ error: "Stripe is not configured" }, { status: 500 });
  }
  const mode = await getStripeModeAsync();
  const meta = metaContextFromRequest(req, body);

  const orderNumber = `EBOOK-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const notes = withGclidTag(sanitizeAdSource(body.adSource), body.gclid) || null;

  const orderRow = {
    order_number: orderNumber,
    customer_name: customerName,
    customer_email: customerEmail,
    customer_phone: null,
    shipping_method: "digital",
    shipping_address: null,
    shipping_city: null,
    shipping_postcode: null,
    items: [{ name: `${EBOOK_TITLE} (PDF eBook)`, price: EBOOK_PRICE, quantity: 1, product_id: null, image_url: null, type: "ebook" }],
    subtotal: EBOOK_PRICE,
    shipping_cost: 0,
    total: EBOOK_PRICE,
    payment_status: "pending",
    notes,
    gift_card_code: giftCardApplied,
    gift_card_cover: giftCardCover,
  };

  // Gift card covers the whole price — no payment needed. Settle immediately
  // (redeem + email) through the same claim path the webhooks use.
  if (chargeTotal === 0) {
    const { error } = await supabaseAdmin
      .from("shop_orders")
      .insert({ ...orderRow, stripe_session_id: `free_${orderNumber}` });
    if (error) {
      console.error("Failed to store free ebook order:", error);
      return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
    }
    const order = await findEbookOrderByNumber(orderNumber);
    if (order) {
      const won = await claimShopOrder(order.id);
      if (won) await settleEbookOrder(order);
    }
    await sendCapiEvent({
      eventName: "Purchase",
      eventId: orderNumber,
      email: customerEmail,
      name: customerName,
      value: 0,
      sourceUrl: "https://theslimestudio.co.uk/ebook",
      ...meta,
    });
    return NextResponse.json({ free: true, orderNumber });
  }

  try {
    const intent = await stripe.paymentIntents.create({
      amount: Math.round(chargeTotal * 100),
      currency: "gbp",
      automatic_payment_methods: { enabled: true },
      receipt_email: customerEmail,
      description: `${EBOOK_TITLE} — ${orderNumber}`,
      metadata: {
        type: "ebook",
        ebook_order_number: orderNumber,
        stripeMode: mode,
        purchaser_name: customerName,
        purchaser_email: customerEmail,
        adSource: sanitizeAdSource(body.adSource) || "",
        gclid: (sanitizeGclid(body.gclid) || "").slice(0, 255),
        fbp: (body.fbp || "").slice(0, 400),
        fbc: (body.fbc || "").slice(0, 400),
        cip: (meta.clientIp || "").slice(0, 100),
        cua: (meta.userAgent || "").slice(0, 400),
      },
    });

    // The pending order row is the fulfilment record — admins see it in
    // Dashboard → Orders and refunds work through the existing flow.
    // shipping_method "digital" marks it so shop settlement never ships it.
    const { error } = await supabaseAdmin
      .from("shop_orders")
      .insert({ ...orderRow, stripe_session_id: intent.id });
    if (error) {
      console.error("Failed to store ebook order:", error);
      return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
    }

    await sendCapiEvent({
      eventName: "InitiateCheckout",
      eventId: intent.id,
      email: customerEmail,
      name: customerName,
      value: chargeTotal,
      sourceUrl: "https://theslimestudio.co.uk/ebook",
      ...meta,
    });

    return NextResponse.json({ clientSecret: intent.client_secret, paymentIntentId: intent.id, mode });
  } catch (err) {
    console.error("Ebook payment intent error:", err);
    return NextResponse.json({ error: "Failed to start payment. Please try again." }, { status: 500 });
  }
}
