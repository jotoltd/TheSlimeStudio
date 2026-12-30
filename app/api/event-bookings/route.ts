import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { getStripeModeAsync, getStripeKeysForMode } from "@/lib/stripe";
import { sendCapiEvent, metaContextFromRequest } from "@/lib/capi";
import { withGclidTag, notesForStripeMetadata, sanitizeAdSource } from "@/lib/google-ads";
import { rateLimited, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

type BookingRow = {
  id: string;
  quantity: number;
  email: string;
  name: string;
  phone: string | null;
  notes: string | null;
};
type EventRow = { id: string; title: string; slug: string | null; price: string };
type InstanceRow = { id: string; date: string; start_time: string };

// POST — create a booking for an event instance
export async function POST(req: NextRequest) {
  if (rateLimited(`event-booking:${clientIp(req)}`, 20, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }
  const body = await req.json();
  const { instance_id, event_id, name, email: rawEmail, phone, quantity } = body;
  const email = String(rawEmail || "").trim().toLowerCase();

  if (!instance_id || !event_id || !name || !email || !quantity) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty < 1 || qty > 50) {
    return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
  }

  // Fetch the instance and event
  const { data: instance, error: instError } = await supabaseAdmin
    .from("special_event_instances")
    .select("*")
    .eq("id", instance_id)
    .single();
  if (instError || !instance) {
    return NextResponse.json({ error: "Event instance not found" }, { status: 404 });
  }

  if (instance.status === "cancelled") {
    return NextResponse.json({ error: "This session has been cancelled" }, { status: 400 });
  }

  const { data: event, error: eventError } = await supabaseAdmin
    .from("special_events")
    .select("*")
    .eq("id", event_id)
    .single();
  if (eventError || !event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  if (!event.is_active) {
    return NextResponse.json({ error: "This event is no longer available" }, { status: 400 });
  }

  // Check capacity
  const capacity = instance.capacity || event.capacity;
  const { data: existingBookings } = await supabaseAdmin
    .from("special_event_bookings")
    .select("quantity")
    .eq("instance_id", instance_id)
    .eq("payment_status", "paid");
  const booked = (existingBookings || []).reduce((sum: number, b: { quantity: number }) => sum + b.quantity, 0);
  const remaining = capacity - booked;

  if (qty > remaining) {
    return NextResponse.json({ error: `Only ${remaining} spots remaining` }, { status: 400 });
  }

  const totalPrice = parseFloat(event.price) * qty;

  // Create the booking record (pending payment)
  const { data: booking, error: bookingError } = await supabaseAdmin
    .from("special_event_bookings")
    .insert({
      instance_id,
      event_id,
      name: name.trim(),
      email: email.trim(),
      phone: phone || null,
      quantity: qty,
      total_price: totalPrice,
      payment_status: "pending",
      notes: withGclidTag(sanitizeAdSource(body.adSource), body.gclid),
    })
    .select()
    .single();

  if (bookingError) {
    console.error("event booking insert error:", bookingError);
    return NextResponse.json({ error: "Failed to create booking" }, { status: 500 });
  }

  // Determine payment provider
  const { data: settings } = await supabaseAdmin
    .from("site_settings")
    .select("payment_provider")
    .eq("id", 1)
    .single();
  const provider = settings?.payment_provider || "stripe";

  const meta = metaContextFromRequest(req, body);
  await sendCapiEvent({
    eventName: "InitiateCheckout",
    eventId: `ic_${booking.id}`,
    email: booking.email,
    name: booking.name,
    phone: booking.phone,
    value: totalPrice,
    sourceUrl: `https://theslimestudio.co.uk/events/${event.slug || event.id}`,
    ...meta,
  });

  // Create checkout
  if (provider === "sumup") {
    return createSumUpCheckout(booking, event, instance, totalPrice);
  }
  return createStripeCheckout(booking, event, instance, totalPrice, meta);
}

async function createStripeCheckout(booking: BookingRow, event: EventRow, instance: InstanceRow, total: number, meta?: { clientIp: string | null; userAgent: string | null; fbp: string | null; fbc: string | null }) {
  const mode = await getStripeModeAsync();
  const keys = getStripeKeysForMode(mode);
  const STRIPE_SECRET = keys.secretKey;

  if (!STRIPE_SECRET) {
    return NextResponse.json({ error: "Payment not configured" }, { status: 500 });
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL || "https://theslimestudio.co.uk";

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${STRIPE_SECRET}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      mode: "payment",
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "gbp",
      "line_items[0][price_data][unit_amount]": String(Math.round(total * 100)),
      "line_items[0][price_data][product_data][name]": `${event.title} — ${instance.date} ${instance.start_time}`,
      success_url: `${origin}/events/${event.slug || event.id}?booked=1&qty=${booking.quantity}&total=${total}&date=${encodeURIComponent(instance.date)}&time=${encodeURIComponent(instance.start_time)}&sid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/events/${event.slug || event.id}?cancelled=1`,
      "metadata[event_booking_id]": booking.id,
      "metadata[booking_type]": "special_event",
      "metadata[instance_id]": instance.id,
      "metadata[event_id]": event.id,
      "metadata[adSource]": notesForStripeMetadata(booking.notes),
      "metadata[fbp]": (meta?.fbp || "").slice(0, 400),
      "metadata[fbc]": (meta?.fbc || "").slice(0, 400),
      "metadata[cip]": (meta?.clientIp || "").slice(0, 100),
      "metadata[cua]": (meta?.userAgent || "").slice(0, 400),
      customer_email: booking.email,
      "payment_intent_data[receipt_email]": booking.email,
      "payment_intent_data[description]": `Special Event — ${event.title} — ${instance.date} at ${instance.start_time}`,
      "payment_intent_data[metadata][type]": "special_event",
    }).toString(),
  });

  const data = await res.json();
  if (data.error) {
    console.error("SumUp event checkout error:", JSON.stringify(data.error));
    return NextResponse.json({ error: "Failed to start payment. Please try again." }, { status: 500 });
  }

  // Update booking with payment reference
  await supabaseAdmin
    .from("special_event_bookings")
    .update({ payment_reference: data.id })
    .eq("id", booking.id);

  return NextResponse.json({ url: data.url });
}

async function createSumUpCheckout(booking: BookingRow, event: EventRow, instance: InstanceRow, total: number) {
  const SUMUP_KEY = process.env.SUMUP_API_KEY;
  if (!SUMUP_KEY) {
    return NextResponse.json({ error: "Payment not configured" }, { status: 500 });
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL || "https://theslimestudio.co.uk";

  const checkoutRef = `SLM-EVENT-${booking.id.slice(0, 8)}`;

  const res = await fetch("https://api.sumup.com/v0.1/checkouts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SUMUP_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      checkout_reference: checkoutRef,
      amount: total.toFixed(2),
      currency: "GBP",
      merchant_code: process.env.SUMUP_MERCHANT_CODE || "",
      description: `${event.title} — ${instance.date} ${instance.start_time}`,
      return_url: `${origin}/events/${event.slug || event.id}?booked=1&qty=${booking.quantity}&total=${total}&date=${encodeURIComponent(instance.date)}&time=${encodeURIComponent(instance.start_time)}&ref=${checkoutRef}`,
    }),
  });

  const data = await res.json();
  if (data.error || !data.id) {
    return NextResponse.json({ error: data.error?.message || "Failed to create checkout" }, { status: 500 });
  }

  // Store our checkout_reference, not SumUp's checkout id — the webhook and
  // the admin refund path both key off the SLM-EVENT-... reference.
  await supabaseAdmin
    .from("special_event_bookings")
    .update({ payment_reference: checkoutRef })
    .eq("id", booking.id);

  return NextResponse.json({ url: data.hosted_checkout_url || data.url });
}
