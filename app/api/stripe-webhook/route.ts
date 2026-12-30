import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync, getStripeModeAsync, getStripeKeysForMode } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { createPaidBooking } from "@/lib/create-booking";
import { claimShopOrder, settleShopOrder } from "@/lib/order-settlement";
import { activateGiftCardsForPayment, cancelPendingGiftCards } from "@/lib/gift-cards";
import { sendCapiEvent } from "@/lib/capi";
import { gclidFromNotes, uploadClickConversion, sanitizeGclid } from "@/lib/google-ads";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const mode = await getStripeModeAsync();
  const stripe = await getStripeAsync();
  if (!stripe) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
  }

  const keys = getStripeKeysForMode(mode);
  const webhookSecret = keys.webhookSecret;

  if (!webhookSecret) {
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  const body = await req.text();
  const signature = req.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (e) {
    console.error("Webhook signature verification failed:", e);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as {
          id: string;
          metadata?: { bookingId?: string; subscriberId?: string; type?: string; order_number?: string; gift_card_code?: string; gift_card_codes?: string; gift_card_count?: string; amount?: string; purchaser_name?: string; purchaser_email?: string; gift_card_cover?: string; booking_type?: string; event_booking_id?: string; ebook_order_number?: string; adSource?: string; gclid?: string; price?: string; fbp?: string; fbc?: string; cip?: string; cua?: string };
          payment_status: string;
          amount_total?: number | null;
        };

        // Special event booking
        if (session.metadata?.booking_type === "special_event" && session.metadata?.event_booking_id) {
          await supabaseAdmin
            .from("special_event_bookings")
            .update({
              payment_status: "paid",
              ...(session.metadata?.adSource ? { notes: session.metadata.adSource } : {}),
            })
            .eq("id", session.metadata.event_booking_id);

          // Send confirmation email
          try {
            const { data: booking } = await supabaseAdmin
              .from("special_event_bookings")
              .select("name, email, quantity, total_price, event_id, instance_id, notes")
              .eq("id", session.metadata.event_booking_id)
              .single();
            if (booking) {
              // Google Ads offline conversion — orderId matches the browser
              // tag's transaction_id (the Stripe session id in the sid param).
              const gclid = gclidFromNotes(booking.notes);
              if (gclid) {
                await uploadClickConversion({ gclid, value: booking.total_price, orderId: session.id }).catch(() => {});
              }

              // Server-side Purchase event — the browser pixel on the event
              // confirmation page can't always be relied on.
              await sendCapiEvent({
                eventName: "Purchase",
                eventId: session.id,
                email: booking.email,
                name: booking.name,
                value: booking.total_price,
                sourceUrl: "https://theslimestudio.co.uk/events",
                clientIp: session.metadata.cip || null,
                userAgent: session.metadata.cua || null,
                fbp: session.metadata.fbp || null,
                fbc: session.metadata.fbc || null,
              });

              const { data: event } = await supabaseAdmin
                .from("special_events")
                .select("title, duration_minutes, pricing_model")
                .eq("id", booking.event_id)
                .single();
              const { data: instance } = await supabaseAdmin
                .from("special_event_instances")
                .select("date, start_time")
                .eq("id", booking.instance_id)
                .single();
              if (event && instance) {
                const { sendEventBookingEmails } = await import("@/lib/email");
                await sendEventBookingEmails({
                  name: booking.name,
                  email: booking.email,
                  eventTitle: event.title,
                  date: instance.date,
                  startTime: instance.start_time,
                  durationMinutes: event.duration_minutes,
                  quantity: booking.quantity,
                  totalPrice: booking.total_price,
                  pricingModel: event.pricing_model,
                  adSource: booking.notes,
                });
              }
            }
          } catch (e) {
            console.error("Failed to send event booking email:", e);
          }
        }

        // Gift card purchase — activate every pending card on this payment.
        // A cart order creates N cards sharing payment_reference = session.id;
        // single-card orders resolve the same way.
        if (session.metadata?.type === "gift_card") {
          // Only the request that flips pending → active sends each email, so
          // it goes out exactly once whether the webhook or the success page
          // confirms payment first.
          await activateGiftCardsForPayment(session.id);

          // Server-side Purchase — browser pixel on /gift-card/success can't
          // be relied on (ad blockers, iOS). eventId = the card codes joined,
          // which is exactly what the browser tag uses as its eventID, so
          // Meta dedupes when both fire.
          const md = session.metadata;
          await sendCapiEvent({
            eventName: "Purchase",
            eventId: md.gift_card_codes || md.gift_card_code || session.id,
            email: md.purchaser_email || null,
            name: md.purchaser_name || null,
            value: md.amount ? parseFloat(md.amount) : session.amount_total ? session.amount_total / 100 : 0,
            sourceUrl: "https://theslimestudio.co.uk/gift-card",
            clientIp: md.cip || null,
            userAgent: md.cua || null,
            fbp: md.fbp || null,
            fbc: md.fbc || null,
          });
        }

        // eBook purchase — claim + settle sends the download email exactly
        // once across webhook / success-page races (pending → paid guard).
        if (session.metadata?.type === "ebook") {
          const { findEbookOrderByNumber, findEbookOrderByPaymentRef, settleEbookOrder, isEbookOrderNumber } = await import("@/lib/ebook");
          const ebookOrderNumber = session.metadata.ebook_order_number || "";
          const order = isEbookOrderNumber(ebookOrderNumber)
            ? await findEbookOrderByNumber(ebookOrderNumber)
            : await findEbookOrderByPaymentRef(session.id);
          if (order && order.payment_status !== "paid") {
            const won = await claimShopOrder(order.id);
            if (won) await settleEbookOrder(order);
          }
        }

        if (session.metadata?.bookingId && session.metadata?.type !== "subscription") {
          await supabaseAdmin
            .from("bookings")
            .update({ payment_status: "paid" })
            .eq("id", session.metadata.bookingId);
        }

        if (session.metadata?.subscriberId) {
          await supabaseAdmin
            .from("subscribers")
            .update({ status: "active", payment_status: "paid" })
            .eq("id", session.metadata.subscriberId);

          const subGclid = sanitizeGclid(session.metadata?.gclid);
          if (subGclid) {
            await uploadClickConversion({
              gclid: subGclid,
              value: parseFloat(session.metadata.price || "0") || 0,
              orderId: session.id,
            }).catch(() => {});
          }
        }

        // Shop order: mark as paid and decrement stock
        if (session.metadata?.order_number) {
          const { data: order } = await supabaseAdmin
            .from("shop_orders")
            .select("*")
            .eq("order_number", session.metadata.order_number)
            .single();

          if (order) {
            // Atomic claim — Stripe retries webhooks, and without this guard a
            // redelivery would double-decrement stock, double-send email, and
            // double-redeem the gift card.
            const won = await claimShopOrder(order.id);
            if (!won) break;

            // Google Ads offline conversion — gclid travels via session
            // metadata; orderId matches the browser tag's transaction_id.
            const orderGclid = sanitizeGclid(session.metadata?.gclid);

            await settleShopOrder(
              {
                ...order,
                // The gift-card cover lives in session metadata for Stripe
                // orders (shop_orders.gift_card_cover is written by the SumUp
                // path); prefer the column when present.
                gift_card_cover:
                  Number(order.gift_card_cover) > 0
                    ? Number(order.gift_card_cover)
                    : Number(session.metadata?.gift_card_cover) || 0,
                gift_card_code: order.gift_card_code || session.metadata?.gift_card_code || null,
              },
              { gclid: orderGclid || undefined },
            );
          }
        }
        break;
      }

      case "checkout.session.expired": {
        const session = event.data.object as {
          id: string;
          metadata?: { bookingId?: string; subscriberId?: string; type?: string; order_number?: string; ebook_order_number?: string; booking_type?: string; event_booking_id?: string };
        };

        // Special event booking expired
        if (session.metadata?.booking_type === "special_event" && session.metadata?.event_booking_id) {
          await supabaseAdmin
            .from("special_event_bookings")
            .update({ payment_status: "cancelled" })
            .eq("id", session.metadata.event_booking_id);
        }

        if (session.metadata?.bookingId && session.metadata?.type !== "subscription") {
          await supabaseAdmin
            .from("bookings")
            .update({ payment_status: "expired" })
            .eq("id", session.metadata.bookingId);
        }

        // Mark expired shop orders
        if (session.metadata?.order_number) {
          await supabaseAdmin
            .from("shop_orders")
            .update({ payment_status: "expired" })
            .eq("order_number", session.metadata.order_number);
        }

        // Gift card checkout abandoned — cancel its pending cards now rather
        // than waiting for the 24h sweeper.
        if (session.metadata?.type === "gift_card") {
          await cancelPendingGiftCards(session.id);
        }

        // Abandoned ebook checkout — mark the pending order expired.
        if (session.metadata?.type === "ebook" && session.metadata?.ebook_order_number) {
          await supabaseAdmin
            .from("shop_orders")
            .update({ payment_status: "expired" })
            .eq("order_number", session.metadata.ebook_order_number)
            .eq("payment_status", "pending");
        }
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object as {
          metadata?: { bookingId?: string; subscriberId?: string };
        };

        if (charge.metadata?.bookingId) {
          await supabaseAdmin
            .from("bookings")
            .update({ payment_status: "refunded" })
            .eq("id", charge.metadata.bookingId);
        }
        break;
      }

      case "payment_intent.succeeded": {
        const intent = event.data.object as {
          id: string;
          amount: number;
          metadata?: {
            bookingId?: string;
            type?: string;
            name?: string;
            email?: string;
            date?: string;
            timeSlot?: string;
            people?: string;
            totalPrice?: string;
            phone?: string;
            discountCode?: string;
            adSource?: string;
            gclid?: string;
            deviceToken?: string;
            fbp?: string;
            fbc?: string;
            cip?: string;
            cua?: string;
            gift_card_code?: string;
            giftCardCode?: string;
            giftCardAmount?: string;
            sessionType?: string;
          };
        };

        if (intent.metadata?.type === "subscription") break;

        // In-app gift card purchase (PaymentSheet) — same activation as the
        // hosted checkout flow; also confirmed client-side via
        // /api/confirm-gift-card, and only the pending → active transition
        // sends the email so a double-fire is harmless.
        if (intent.metadata?.type === "gift_card") {
          await activateGiftCardsForPayment(intent.id);
          break;
        }

        // Embedded eBook purchase — same pending → paid claim as the hosted
        // checkout path so the download email can't double-send.
        if (intent.metadata?.type === "ebook") {
          const { findEbookOrderByPaymentRef, settleEbookOrder } = await import("@/lib/ebook");
          const order = await findEbookOrderByPaymentRef(intent.id);
          if (order && order.payment_status !== "paid") {
            const won = await claimShopOrder(order.id);
            if (won) await settleEbookOrder(order);
          }
          break;
        }

        // If bookingId exists, update it (old checkout session flow)
        if (intent.metadata?.bookingId) {
          await supabaseAdmin
            .from("bookings")
            .update({ payment_status: "paid" })
            .eq("id", intent.metadata.bookingId);
          break;
        }

        // Safety net for the new flow.
        //
        // Normally /api/confirm-booking creates the booking from the browser once
        // payment succeeds. If the customer closes the tab, loses signal, or the
        // browser suspends the page before that request lands, the payment would
        // succeed with no booking ever being recorded. createPaidBooking is
        // idempotent (keyed on the payment intent id and backed by a unique index)
        // so running it here cannot create a duplicate.
        const md = intent.metadata;
        if (md?.email && md?.date && md?.timeSlot) {
          const result = await createPaidBooking({
            paymentRef: intent.id,
            name: md.name || "",
            email: md.email,
            phone: md.phone || null,
            date: md.date,
            timeSlot: md.timeSlot,
            people: parseInt(md.people || "1", 10),
            totalPrice: md.totalPrice ? parseFloat(md.totalPrice) : intent.amount / 100,
            isParty: md.type === "party",
            discountCode: md.discountCode || null,
            giftCardCode: md.giftCardCode || null,
            giftCardAmount: Number(md.giftCardAmount) || 0,
            adSource: md.adSource || null,
            gclid: md.gclid || null,
            deviceToken: md.deviceToken || null,
            sessionType: md.sessionType || null,
          });
          if (result.created) {
            console.warn(`[stripe-webhook] Recovered booking ${result.bookingId} for ${intent.id} — client never confirmed it.`);
          }

          // Server-side Purchase — event_id matches the browser event
          // (paymentIntentId) so Meta dedupes if the client also fired it.
          await sendCapiEvent({
            eventName: "Purchase",
            eventId: intent.id,
            email: md.email,
            name: md.name,
            phone: md.phone,
            value: md.totalPrice ? parseFloat(md.totalPrice) : intent.amount / 100,
            sourceUrl: "https://theslimestudio.co.uk/booking",
            clientIp: md.cip || null,
            userAgent: md.cua || null,
            fbp: md.fbp || null,
            fbc: md.fbc || null,
          });
        }
        break;
      }

      case "payment_intent.payment_failed": {
        const intent = event.data.object as {
          id: string;
          metadata?: { bookingId?: string; type?: string };
        };

        if (intent.metadata?.bookingId && intent.metadata?.type !== "subscription") {
          await supabaseAdmin
            .from("bookings")
            .update({ payment_status: "unpaid" })
            .eq("id", intent.metadata.bookingId);
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (e) {
    console.error("Webhook handler error:", e);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
