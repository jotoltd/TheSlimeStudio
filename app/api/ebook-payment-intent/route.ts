import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync, getStripeModeAsync } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { withGclidTag, sanitizeAdSource, sanitizeGclid } from "@/lib/google-ads";
import { metaContextFromRequest, sendCapiEvent } from "@/lib/capi";
import { rateLimited, clientIp } from "@/lib/rate-limit";
import { getEbookPrice, EBOOK_TITLE } from "@/lib/ebook";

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

  if (!customerName || customerName.length > 120) {
    return NextResponse.json({ error: "Please enter your name" }, { status: 400 });
  }
  if (!EMAIL_RE.test(customerEmail)) {
    return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
  }

  const stripe = await getStripeAsync();
  if (!stripe) {
    return NextResponse.json({ error: "Stripe is not configured" }, { status: 500 });
  }
  const mode = await getStripeModeAsync();
  const meta = metaContextFromRequest(req, body);

  const price = await getEbookPrice();
  const orderNumber = `EBOOK-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const notes = withGclidTag(sanitizeAdSource(body.adSource), body.gclid) || null;

  try {
    const intent = await stripe.paymentIntents.create({
      amount: Math.round(price * 100),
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
    const { error } = await supabaseAdmin.from("shop_orders").insert({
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
      stripe_session_id: intent.id,
      notes,
    });
    if (error) {
      console.error("Failed to store ebook order:", error);
      return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
    }

    await sendCapiEvent({
      eventName: "InitiateCheckout",
      eventId: intent.id,
      email: customerEmail,
      name: customerName,
      value: price,
      sourceUrl: "https://theslimestudio.co.uk/ebook",
      ...meta,
    });

    return NextResponse.json({ clientSecret: intent.client_secret, paymentIntentId: intent.id, mode });
  } catch (err) {
    console.error("Ebook payment intent error:", err);
    return NextResponse.json({ error: "Failed to start payment. Please try again." }, { status: 500 });
  }
}
