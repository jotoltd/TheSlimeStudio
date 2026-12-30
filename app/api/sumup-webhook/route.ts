import { NextRequest, NextResponse } from "next/server";
import { verifySumUpPayment } from "@/lib/payment";
import { supabaseAdmin } from "@/lib/supabase";
import { sendCapiEvent } from "@/lib/capi";
import {
  claimPendingBooking,
  settleExistingBooking,
} from "@/lib/create-booking";
import { claimShopOrder, settleShopOrder } from "@/lib/order-settlement";
import { gclidFromNotes, uploadClickConversion } from "@/lib/google-ads";

export const runtime = "nodejs";

/**
 * SumUp webhook endpoint.
 *
 * SumUp sends a POST to this URL when a checkout status changes.
 * The payload includes the checkout_reference and status.
 *
 * We use this as a fallback: if the client never returns from the SumUp
 * redirect to confirm the booking, this webhook will mark it as paid
 * (or create it if missing).
 *
 * Set the webhook URL in the SumUp dashboard to:
 *   https://theslimestudio.co.uk/api/sumup-webhook
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const checkoutRef = body.checkout_reference || body.checkoutRef;
    const status = (body.status || "").toUpperCase();

    if (!checkoutRef) {
      return NextResponse.json({ error: "Missing checkout_reference" }, { status: 400 });
    }

    // Deliberately not gating on the payload status: SumUp's event vocabulary
    // varies ("PAID", "SUCCESSFUL", "CHECKOUT_STATUS_CHANGED"), and we verify
    // against the API below regardless. Only skip states that are clearly final
    // and unpaid, so we don't spend an API call on them.
    if (status === "FAILED" || status === "CANCELLED" || status === "EXPIRED") {
      return NextResponse.json({ received: true, status });
    }

    // Find the pending booking
    const { data: booking } = await supabaseAdmin
      .from("bookings")
      .select("*")
      .eq("stripe_session_id", checkoutRef)
      .single();

    // If booking already paid, nothing to do
    if (booking && booking.payment_status === "paid") {
      return NextResponse.json({ received: true, alreadyPaid: true });
    }

    // Check if this is a special event booking (reference starts with SLM-EVENT-)
    if (checkoutRef.startsWith("SLM-EVENT-")) {
      const { data: eventBooking } = await supabaseAdmin
        .from("special_event_bookings")
        .select("*")
        .eq("payment_reference", checkoutRef)
        .single();

      if (eventBooking && eventBooking.payment_status === "paid") {
        return NextResponse.json({ received: true, alreadyPaid: true });
      }

      // Verify with SumUp that the checkout is actually paid
      const eventVerification = await verifySumUpPayment(checkoutRef);
      if (!eventVerification.paid) {
        return NextResponse.json({ received: true, notPaid: true });
      }

      if (eventBooking) {
        await supabaseAdmin
          .from("special_event_bookings")
          .update({ payment_status: "paid" })
          .eq("id", eventBooking.id);

        const eventGclid = gclidFromNotes(eventBooking.notes);
        if (eventGclid) {
          await uploadClickConversion({ gclid: eventGclid, value: eventBooking.total_price, orderId: checkoutRef }).catch(() => {});
        }

        await sendCapiEvent({
          eventName: "Purchase",
          eventId: `event_${eventBooking.id}`,
          email: eventBooking.email,
          name: eventBooking.name,
          value: eventBooking.total_price,
          sourceUrl: "https://theslimestudio.co.uk/events",
        });

        // Send confirmation email
        try {
          const { data: event } = await supabaseAdmin
            .from("special_events")
            .select("title, duration_minutes, pricing_model")
            .eq("id", eventBooking.event_id)
            .single();
          const { data: instance } = await supabaseAdmin
            .from("special_event_instances")
            .select("date, start_time")
            .eq("id", eventBooking.instance_id)
            .single();
          if (event && instance) {
            const { sendEventBookingEmails } = await import("@/lib/email");
            await sendEventBookingEmails({
              name: eventBooking.name,
              email: eventBooking.email,
              eventTitle: event.title,
              date: instance.date,
              startTime: instance.start_time,
              durationMinutes: event.duration_minutes,
              quantity: eventBooking.quantity,
              totalPrice: eventBooking.total_price,
              pricingModel: event.pricing_model,
              adSource: eventBooking.notes,
            });
          }
        } catch (e) {
          console.error("Failed to send event booking email:", e);
        }

        return NextResponse.json({ received: true, recovered: true, eventBookingId: eventBooking.id });
      }
    }

    // Verify with SumUp that the checkout is actually paid (don't trust the webhook
    // alone). Falls back to settled transaction history if the checkout object has
    // already been purged, which happens for retried/late webhook deliveries.
    const verification = await verifySumUpPayment(checkoutRef);
    if (!verification.paid) {
      console.error("[sumup-webhook] Checkout not paid on SumUp:", checkoutRef);
      return NextResponse.json({ received: true, notPaid: true });
    }

    // If booking exists but is pending, mark as paid and settle — atomically,
    // so a racing /api/sumup-confirm-booking can't double-send emails,
    // double-award loyalty, or double-redeem the gift card.
    if (booking) {
      const won = await claimPendingBooking(booking.id);
      if (!won) {
        return NextResponse.json({ received: true, alreadyPaid: true });
      }

      await settleExistingBooking(booking, checkoutRef);

      const gclid = gclidFromNotes(booking.notes);
      if (gclid) {
        await uploadClickConversion({ gclid, value: booking.total_price, orderId: checkoutRef }).catch(() => {});
      }

      console.warn(`[sumup-webhook] Recovered booking ${booking.id} for ${checkoutRef} — client never confirmed.`);

      await sendCapiEvent({
        eventName: "Purchase",
        eventId: checkoutRef,
        email: booking.email,
        name: booking.name,
        phone: booking.phone,
        value: booking.total_price,
        sourceUrl: "https://theslimestudio.co.uk/booking",
      });

      return NextResponse.json({ received: true, recovered: true, bookingId: booking.id });
    }

    // Not a booking — check for a pending gift card purchase. Without this the
    // card only activates via the success-page redirect, so a closed browser
    // would leave a paid card pending forever.
    const { data: giftCard } = await supabaseAdmin
      .from("gift_cards")
      .select("id, code, balance, initial_value, expiry_date, purchaser_name, purchaser_email, recipient_name, recipient_email, message, ad_source, status")
      .eq("payment_reference", checkoutRef)
      .single();

    if (giftCard) {
      const { data: activated } = await supabaseAdmin
        .from("gift_cards")
        .update({ status: "active" })
        .eq("id", giftCard.id)
        .eq("status", "pending")
        .select("id");

      // Only the caller that flips pending → active emails, so this can't
      // double-send when the success page also confirms the payment.
      if (activated && activated.length > 0) {
        try {
          const { sendGiftCardEmail } = await import("@/lib/email");
          await sendGiftCardEmail({
            code: giftCard.code,
            amount: Number(giftCard.initial_value ?? giftCard.balance) || 0,
            expiryDate: giftCard.expiry_date,
            purchaserName: giftCard.purchaser_name || "there",
            purchaserEmail: giftCard.purchaser_email,
            recipientName: giftCard.recipient_name,
            recipientEmail: giftCard.recipient_email,
            message: giftCard.message,
          });
        } catch (e) {
          console.error("[sumup-webhook] Failed to send gift card email:", e);
        }

        // Server-side Purchase — eventId = card code matches the browser
        // tag's eventID on the success page, so Meta dedupes when both fire.
        await sendCapiEvent({
          eventName: "Purchase",
          eventId: giftCard.code,
          email: giftCard.purchaser_email || null,
          name: giftCard.purchaser_name || null,
          value: Number(giftCard.initial_value ?? giftCard.balance) || 0,
          sourceUrl: "https://theslimestudio.co.uk/gift-card",
        });
      }

      const gcGclid = gclidFromNotes(giftCard.ad_source);
      if (gcGclid) {
        await uploadClickConversion({ gclid: gcGclid, value: giftCard.balance, orderId: giftCard.code }).catch(() => {});
      }

      return NextResponse.json({ received: true, recovered: true, giftCardId: giftCard.id });
    }

    // eBook order recovery — must run before the generic shop-order lookup
    // below, which would otherwise claim the order and send a shipping
    // confirmation for a digital product.
    const { data: ebookOrder } = await supabaseAdmin
      .from("shop_orders")
      .select("id, order_number, customer_name, customer_email, total, payment_status, notes")
      .eq("stripe_session_id", checkoutRef)
      .like("order_number", "EBOOK-%")
      .maybeSingle();

    if (ebookOrder) {
      if (ebookOrder.payment_status !== "paid") {
        const won = await claimShopOrder(ebookOrder.id);
        if (won) {
          const { settleEbookOrder } = await import("@/lib/ebook");
          await settleEbookOrder(ebookOrder);
          console.warn(`[sumup-webhook] Recovered ebook order ${ebookOrder.order_number} for ${checkoutRef}.`);
        }
      }
      return NextResponse.json({ received: true, recovered: true, orderNumber: ebookOrder.order_number });
    }

    // Shop order recovery — the success-page redirect calls
    // /api/sumup-confirm-shop-order, but if the customer closes the tab the
    // order would stay pending forever despite being paid.
    const { data: shopOrder } = await supabaseAdmin
      .from("shop_orders")
      .select("*")
      .eq("stripe_session_id", checkoutRef)
      .maybeSingle();

    if (shopOrder) {
      if (shopOrder.payment_status === "paid") {
        return NextResponse.json({ received: true, alreadyPaid: true });
      }
      // verifySumUpPayment was already called above and returned paid.
      const won = await claimShopOrder(shopOrder.id);
      if (won) {
        await settleShopOrder(shopOrder);
        console.warn(`[sumup-webhook] Recovered shop order ${shopOrder.order_number} for ${checkoutRef}.`);
      }
      return NextResponse.json({ received: true, recovered: true, orderNumber: shopOrder.order_number });
    }

    // Booking not found — can't create without customer details
    // (SumUp webhooks don't include customer booking details, only checkout info)
    console.error(`[sumup-webhook] Booking ${checkoutRef} not found in DB and no customer details available in webhook`);
    return NextResponse.json({
      received: true,
      bookingNotFound: true,
      message: "Booking was not found. Customer details are not available in SumUp webhooks.",
    });
  } catch (e) {
    console.error("[sumup-webhook] Error:", e);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
