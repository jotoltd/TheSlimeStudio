import { NextRequest, NextResponse } from "next/server";
import { supabase, supabaseAdmin } from "@/lib/supabase";
import { verifyToken } from "@/lib/auth";
import { getResend, EMAIL_FROM, cancellationHtml, emailWrapper, logEmail, emailEnabled, emailTemplates } from "@/lib/email";
import { getStripeAsync } from "@/lib/stripe";
import { sendPushToCustomerOrDevice } from "@/lib/apns";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Verify admin auth
  const token = req.cookies.get("admin_token")?.value;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const payload = verifyToken(token);
  if (!payload) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { bookingId } = await req.json();
  if (!bookingId) {
    return NextResponse.json({ error: "Missing booking ID" }, { status: 400 });
  }

  // Fetch booking details before deleting (try admin first, then anon)
  let booking: Record<string, unknown> | null = null;
  const { data: adminData } = await supabaseAdmin
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();
  if (adminData) {
    booking = adminData;
  } else {
    const { data: anonData } = await supabase
      .from("bookings")
      .select("*")
      .eq("id", bookingId)
      .single();
    booking = anonData;
  }

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  // Process Stripe refund if booking was paid
  const b = booking as { email?: string; name?: string; date?: string; time_slot?: string; people?: number; is_party?: boolean; payment_status?: string; stripe_session_id?: string; total_price?: number };
  let refundResult: { refunded: boolean; error?: string } = { refunded: false };

  // SumUp bookings store their checkout ref (SLM-...) in stripe_session_id —
  // SumUp has no refund API for hosted checkouts, so flag it for manual refund.
  const isSumUp = !!b.stripe_session_id?.startsWith("SLM-");

  if (b.payment_status === "paid" && b.stripe_session_id && !isSumUp) {
    try {
      const stripe = await getStripeAsync();
      if (stripe) {
        // stripe_session_id could be a Payment Intent ID (pi_...) or Checkout Session ID (cs_...)
        if (b.stripe_session_id.startsWith("pi_")) {
          const refund = await stripe.refunds.create({
            payment_intent: b.stripe_session_id,
          });
          refundResult = { refunded: refund.status === "succeeded" };
        } else if (b.stripe_session_id.startsWith("cs_")) {
          // For checkout sessions, retrieve the session to get payment_intent
          const session = await stripe.checkout.sessions.retrieve(b.stripe_session_id);
          if (session.payment_intent) {
            const refund = await stripe.refunds.create({
              payment_intent: session.payment_intent as string,
            });
            refundResult = { refunded: refund.status === "succeeded" };
          }
        }
      }
    } catch (e) {
      console.error("Stripe refund error:", e);
      refundResult = { refunded: false, error: e instanceof Error ? e.message : "Unknown error" };
    }
  }

  // Update booking payment status to refunded (instead of deleting)
  if (refundResult.refunded) {
    await supabaseAdmin
      .from("bookings")
      .update({ payment_status: "refunded" })
      .eq("id", bookingId);
  } else if (b.payment_status === "paid") {
    // Paid but not auto-refunded (e.g. a SumUp payment needing a manual
    // refund) — keep the row as "cancelled" so the payment reference and
    // customer details survive for the refund; deleting would erase them.
    const { error: cancelErr } = await supabaseAdmin
      .from("bookings")
      .update({ payment_status: "cancelled" })
      .eq("id", bookingId);
    if (cancelErr) {
      return NextResponse.json({
        error: "Failed to cancel booking. Please try again."
      }, { status: 500 });
    }
  } else {
    // Unpaid booking — no refund involved, safe to delete
    let deleteError: { message: string } | null = null;
    const { error: adminErr } = await supabaseAdmin
      .from("bookings")
      .delete()
      .eq("id", bookingId);
    if (adminErr) {
      const { error: anonErr } = await supabase
        .from("bookings")
        .delete()
        .eq("id", bookingId);
      deleteError = anonErr;
    }

    if (deleteError) {
      return NextResponse.json({
        error: "Failed to cancel booking. Please try again."
      }, { status: 500 });
    }
  }

  // If this was a 2-hour booking, its auto-created `_slot2` placeholder row
  // would otherwise block the next hour forever.
  if (b.stripe_session_id) {
    await supabaseAdmin
      .from("bookings")
      .delete()
      .eq("stripe_session_id", `${b.stripe_session_id}_slot2`);
  }

  // Cancellation push — best-effort, mirrors the confirmation push: looks the
  // customer up by email so it reaches their devices whatever path the
  // booking was made on.
  if (b.email) {
    try {
      const { data: customer } = await supabaseAdmin
        .from("customers")
        .select("id")
        .eq("email", b.email.toLowerCase())
        .maybeSingle();
      const when = b.date
        ? `${new Date(`${b.date}T00:00:00`).toLocaleDateString("en-GB", {
            weekday: "short",
            day: "numeric",
            month: "short",
          })} at ${b.time_slot}`
        : "";
      const tail = refundResult.refunded ? " Your refund is on its way." : isSumUp ? " We'll sort your refund manually." : "";
      // Reaches the device that made the booking (guests too) plus every
      // device linked to the customer account.
      const deviceToken = (booking as { device_token?: string }).device_token;
      await sendPushToCustomerOrDevice(customer?.id, deviceToken, {
        title: "Booking cancelled",
        body: `Your session${when ? ` on ${when}` : ""} has been cancelled.${tail}`,
        data: { kind: "cancellation", link: "account" },
      });
    } catch (e) {
      console.error("Cancellation push failed:", e);
    }
  }

  // Send cancellation email
  if (b.email && (await emailEnabled("cancellation"))) {
    try {
      const r = getResend();
      if (r) {
        const ov = await emailTemplates();
        const subject = ov.email_tpl_cancellation_subject || "Your Booking Has Been Cancelled — The Slime Studio";
        await r.emails.send({
          from: EMAIL_FROM,
          to: b.email,
          subject,
          html: cancellationHtml({
            name: b.name || "",
            date: b.date || "",
            timeSlot: b.time_slot || "",
            people: b.people || 0,
            isParty: b.is_party,
          }, ov),
        });
        await logEmail(b.email, subject, "cancellation", "sent");
      }
    } catch (e) {
      console.error("Failed to send cancellation email:", e);
      if (b.email) await logEmail(b.email, "Your Booking Has Been Cancelled — The Slime Studio", "cancellation", "failed");
    }
  }

  // Tell the waitlist — a cancellation frees spots on this slot, so email
  // the first waitlisters (up to the number of spots freed) that a space
  // opened. Best-effort: never blocks the cancellation response.
  if (!b.is_party && b.date && b.time_slot && b.people && b.people > 0) {
    try {
      const r = getResend();
      if (r) {
        let q = supabaseAdmin
          .from("waitlist")
          .select("id, name, email")
          .eq("date", b.date)
          .eq("time_slot", b.time_slot)
          .is("notified_at", null)
          .order("created_at", { ascending: true })
          .limit(Math.min(b.people, 10));
        // Don't email the customer who just cancelled about their own slot
        if (b.email) q = q.neq("email", b.email.toLowerCase());
        const { data: waiting } = await q;

        const dateStr = new Date(`${b.date}T00:00:00`).toLocaleDateString("en-GB", {
          weekday: "long", day: "numeric", month: "long", year: "numeric",
        });
        for (const w of waiting || []) {
          try {
            await r.emails.send({
              from: EMAIL_FROM,
              to: w.email,
              subject: `A space opened up — ${dateStr} at ${b.time_slot} — The Slime Studio`,
              html: emailWrapper(`
                <h1 style="color: #ff2d78; font-size: 1.5rem; margin-bottom: 16px;">A space just opened up!</h1>
                <p style="color: #333; font-size: 1rem; line-height: 1.6;">Hi ${w.name || "there"},</p>
                <p style="color: #333; font-size: 1rem; line-height: 1.6;">
                  You joined our waitlist for <strong>${dateStr} at ${b.time_slot}</strong> — a booking has just
                  been cancelled, so a space is available. These spots go fast, so grab yours now.
                </p>
                <div style="text-align: center; margin: 24px 0;">
                  <a href="https://theslimestudio.co.uk/booking" style="display: inline-block; background: #ff2d78; color: #fff; text-decoration: none; border-radius: 999px; padding: 12px 28px; font-size: 1rem; font-weight: 600;">Book This Slot</a>
                </div>
                <p style="color: #888; font-size: 0.85rem;">The Slime Studio · Unit 3, The Barn, Market Place, Holt, NR25 6BW</p>
              `),
            });
            await logEmail(w.email, `A space opened up — ${dateStr} at ${b.time_slot} — The Slime Studio`, "waitlist_spot", "sent");
            await supabaseAdmin
              .from("waitlist")
              .update({ notified_at: new Date().toISOString() })
              .eq("id", w.id);
          } catch (e) {
            console.error("Waitlist notify failed:", e);
          }
        }
      }
    } catch (e) {
      console.error("Waitlist notification error:", e);
    }
  }

  return NextResponse.json({
    success: true,
    refunded: refundResult.refunded,
    refundError: refundResult.error,
    manualRefund: isSumUp && b.payment_status === "paid" ? "sumup" : undefined,
  });
}
