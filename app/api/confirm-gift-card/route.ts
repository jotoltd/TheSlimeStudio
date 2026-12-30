import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync } from "@/lib/stripe";
import { activateGiftCardsForPayment } from "@/lib/gift-cards";
import { sendPushToCustomerOrDevice } from "@/lib/apns";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimited, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Called by the app after PaymentSheet completes so the card activates even
// if the Stripe webhook is delayed or not registered for the current mode.
// Activation is keyed on the pending → active transition, so racing the
// webhook sends the gift-card email exactly once.
export async function POST(req: NextRequest) {
  if (rateLimited(`confirm-giftcard:${clientIp(req)}`, 60, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  }
  const { paymentIntentId } = await req.json();
  if (!paymentIntentId) {
    return NextResponse.json({ error: "Missing payment intent ID" }, { status: 400 });
  }

  const stripe = await getStripeAsync();
  if (!stripe) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
  }

  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (intent.status !== "succeeded") {
    return NextResponse.json({ error: "Payment has not been completed" }, { status: 400 });
  }
  if (intent.metadata?.type !== "gift_card" || !intent.metadata?.gift_card_code) {
    return NextResponse.json({ error: "Not a gift card payment" }, { status: 400 });
  }

  // A cart order creates several pending cards sharing this PaymentIntent id.
  const codes = await activateGiftCardsForPayment(intent.id);
  const firstCode = codes[0] || intent.metadata.gift_card_code || "";
  if (!firstCode) {
    return NextResponse.json({ error: "No gift card found for this payment" }, { status: 404 });
  }

  // Confirmation push to the purchaser — best-effort.
  try {
    const { data: card } = await supabaseAdmin
      .from("gift_cards")
      .select("purchaser_email, initial_value, device_token")
      .eq("code", firstCode)
      .single();
    if (card?.purchaser_email || card?.device_token) {
      const { data: customer } = card?.purchaser_email
        ? await supabaseAdmin
            .from("customers")
            .select("id")
            .eq("email", String(card.purchaser_email).toLowerCase())
            .maybeSingle()
        : { data: null };
      await sendPushToCustomerOrDevice(customer?.id, card?.device_token || intent.metadata.deviceToken, {
        title: "Gift card on its way",
        body: codes.length > 1
          ? `Your ${codes.length} gift cards are active — check your email.`
          : `Your £${Number(card?.initial_value || 0).toFixed(0)} gift card ${firstCode} is active — check your email.`,
        data: { kind: "gift_card", code: firstCode, link: "giftcards" },
      });
    }
  } catch (e) {
    console.error("Gift card push failed:", e);
  }

  return NextResponse.json({ ok: true, code: firstCode, codes });
}
