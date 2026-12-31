import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { withGclidTag, sanitizeAdSource } from "@/lib/google-ads";
import { metaContextFromRequest } from "@/lib/capi";
import { getEbookPrice, EBOOK_TITLE } from "@/lib/ebook";
import { rateLimited, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


export async function POST(req: NextRequest) {
  if (rateLimited(`ebook-checkout:${clientIp(req)}`, 20, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }
  const body = await req.json();
  const { name, email: rawEmail, paymentMethod, adSource } = body as {
    name?: string;
    email?: string;
    paymentMethod?: "stripe" | "sumup";
    adSource?: string;
    gclid?: string;
  };

  const customerName = String(name || "").trim();
  const customerEmail = String(rawEmail || "").trim().toLowerCase();

  if (!customerName || customerName.length > 120) {
    return NextResponse.json({ error: "Please enter your name" }, { status: 400 });
  }
  if (!EMAIL_RE.test(customerEmail)) {
    return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
  }
  if (paymentMethod !== "stripe" && paymentMethod !== "sumup") {
    return NextResponse.json({ error: "Invalid payment method" }, { status: 400 });
  }

  const price = await getEbookPrice();
  const orderNumber = `EBOOK-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const notes = withGclidTag(sanitizeAdSource(adSource), body.gclid) || null;
  const metaCtx = metaContextFromRequest(req, body);

  // Digital orders live in shop_orders so they show up in the admin orders
  // dashboard and can be refunded through the existing flow. shipping_method
  // "digital" marks them — settleShopOrder must never run for these.
  const orderRow = {
    order_number: orderNumber,
    customer_name: customerName,
    customer_email: customerEmail,
    customer_phone: null,
    shipping_method: "digital",
    shipping_address: null,
    shipping_city: null,
    shipping_postcode: null,
    items: [{ name: `${EBOOK_TITLE} (PDF eBook)`, price: price, quantity: 1, product_id: null, image_url: null, type: "ebook" }],
    subtotal: price,
    shipping_cost: 0,
    total: price,
    payment_status: "pending",
    notes,
  };

  const origin = req.nextUrl.origin;

  if (paymentMethod === "stripe") {
    const stripe = await getStripeAsync();
    if (!stripe) {
      return NextResponse.json({ error: "Stripe is not configured" }, { status: 500 });
    }

    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: "gbp",
              product_data: {
                name: `Slime Studio ${EBOOK_TITLE}`,
                description: "Step-by-step slime making eBook (PDF) — instant email delivery",
              },
              unit_amount: Math.round(price * 100),
            },
            quantity: 1,
          },
        ],
        success_url: `${origin}/ebook/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/ebook?cancelled=true`,
        customer_email: customerEmail,
        client_reference_id: orderNumber,
        payment_intent_data: {
          description: `eBook — ${orderNumber}`,
          metadata: { type: "ebook", ebook_order_number: orderNumber },
        },
        metadata: {
          type: "ebook",
          ebook_order_number: orderNumber,
          purchaser_name: customerName,
          purchaser_email: customerEmail,
          fbp: metaCtx.fbp || "",
          fbc: metaCtx.fbc || "",
          cip: metaCtx.clientIp || "",
          cua: metaCtx.userAgent || "",
        },
      });

      const { error } = await supabaseAdmin
        .from("shop_orders")
        .insert({ ...orderRow, stripe_session_id: session.id });
      if (error) {
        console.error("Failed to store ebook order:", error);
        return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
      }

      return NextResponse.json({ url: session.url, orderNumber });
    } catch (err) {
      console.error("Ebook checkout error:", err);
      return NextResponse.json({ error: "Failed to create checkout session" }, { status: 500 });
    }
  }

  // SumUp checkout
  const sumUpKey = process.env.SUMUP_API_KEY;
  if (!sumUpKey) {
    return NextResponse.json({ error: "SumUp is not configured" }, { status: 500 });
  }

  const checkoutRef = `SLM-EBOOK-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  try {
    const res = await fetch("https://api.sumup.com/v0.1/checkouts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sumUpKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: price,
        currency: "GBP",
        checkout_reference: checkoutRef,
        description: `Slime Studio ${EBOOK_TITLE} - £${price.toFixed(2)}`,
        merchant_code: process.env.SUMUP_MERCHANT_CODE,
        redirect_url: `${origin}/ebook/success?ref=${checkoutRef}`,
      }),
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error("SumUp ebook checkout error:", errorText);
      return NextResponse.json({ error: "Failed to create SumUp checkout" }, { status: 500 });
    }

    const checkoutData = await res.json();

    const { error } = await supabaseAdmin
      .from("shop_orders")
      .insert({ ...orderRow, stripe_session_id: checkoutRef });
    if (error) {
      console.error("Failed to store ebook order:", error);
      return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
    }

    return NextResponse.json({ url: checkoutData.checkout_url, orderNumber });
  } catch (err) {
    console.error("SumUp ebook checkout error:", err);
    return NextResponse.json({ error: "Failed to create SumUp checkout" }, { status: 500 });
  }
}
