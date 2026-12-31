import { supabaseAdmin, STAMPS_PER_REWARD } from "@/lib/supabase";
import { generateRewardCode, redeemRewardCode } from "@/lib/loyalty-rewards";
import { withGclidTag, uploadClickConversion, sanitizeAdSource } from "@/lib/google-ads";
import { sanitizePushToken } from "@/lib/apns";
import {
  normalizeSessionType,
  sessionTypeFromNotes,
  sessionTypeSummary,
  withSessionTag,
  type SessionType,
} from "@/lib/session-types";
import {
  getResend,
  EMAIL_FROM,
  CONTACT_EMAIL,
  logEmail,
  bookingConfirmationHtml,
  adSourceLabel,
  escapeHtml,
  emailEnabled,
  emailTemplates,
} from "@/lib/email";

export type BookingDetails = {
  paymentRef: string;
  name: string;
  email: string;
  phone?: string | null;
  date: string;
  timeSlot: string;
  people: number;
  totalPrice: number;
  isParty?: boolean;
  discountCode?: string | null;
  giftCardCode?: string | null;
  // Server-stamped cover — how much of the price the gift card paid for.
  // Never trust a client-supplied amount here.
  giftCardAmount?: number | null;
  adSource?: string | null;
  gclid?: string | null;
  deviceToken?: string | null;
  // Standard sessions only — ignored for party bookings.
  sessionType?: SessionType | string | null;
};

export type CreateBookingResult = {
  created: boolean;
  bookingId: string | null;
  overCapacity: boolean;
  error?: string;
};

// Pending checkouts older than this can never complete — Stripe checkout
// sessions die at 24h and SumUp hosted-checkout redirects are one-shot.
const ABANDONED_CHECKOUT_MS = 24 * 3600 * 1000;

// Sweeps abandoned regular bookings. Called from admin routes that are hit
// regularly (e.g. the notifications poll) since there's no cron in this app.
export async function expireStalePendingBookings() {
  const cutoff = new Date(Date.now() - ABANDONED_CHECKOUT_MS).toISOString();
  await supabaseAdmin
    .from("bookings")
    .update({ payment_status: "expired" })
    .eq("payment_status", "pending")
    .lt("created_at", cutoff);
}

export async function expireStalePendingEventBookings() {
  const cutoff = new Date(Date.now() - ABANDONED_CHECKOUT_MS).toISOString();
  await supabaseAdmin
    .from("special_event_bookings")
    .update({ payment_status: "expired" })
    .eq("payment_status", "pending")
    .lt("created_at", cutoff);
}

export async function expireStalePendingGiftCards() {
  const cutoff = new Date(Date.now() - ABANDONED_CHECKOUT_MS).toISOString();
  await supabaseAdmin
    .from("gift_cards")
    .update({ status: "cancelled" })
    .eq("status", "pending")
    .lt("created_at", cutoff);
}

/**
 * Creates a paid booking for a payment that has ALREADY been captured.
 *
 * Rules:
 *  - Idempotent: keyed on paymentRef (Stripe payment intent id / SumUp checkout ref).
 *    Safe to call from both the client confirm flow and the webhook fallback.
 *  - Never discards a paid booking. If the slot is over capacity we still record
 *    the booking and flag it in admin_notes, because the customer's money has
 *    already been taken. Silently dropping it is what caused customers to arrive
 *    with no booking on the system.
 */
export async function createPaidBooking(details: BookingDetails): Promise<CreateBookingResult> {
  const {
    paymentRef, name, email, phone, date, timeSlot,
    people, totalPrice, isParty, discountCode, giftCardCode, giftCardAmount, adSource, gclid, deviceToken, sessionType,
  } = details;

  // Idempotency: has this payment already produced a booking?
  const { data: existing } = await supabaseAdmin
    .from("bookings")
    .select("id")
    .eq("stripe_session_id", paymentRef)
    .limit(1);

  if (existing && existing.length > 0) {
    return { created: false, bookingId: existing[0].id, overCapacity: false };
  }

  // Capacity is informational only — we never refuse a booking that has been
  // paid for. Parties are exempt from slot/daily caps (private hire), so they
  // are never flagged.
  const overCapacity = isParty ? false : await isOverCapacity(date, timeSlot, people);

  const { data, error } = await supabaseAdmin
    .from("bookings")
    .insert({
      date,
      time_slot: timeSlot,
      people,
      total_price: totalPrice,
      name,
      email: email.toLowerCase(),
      phone: phone || null,
      is_party: isParty || false,
      payment_status: "paid",
      stripe_session_id: paymentRef,
      discount_code: discountCode || null,
      notes: isParty
        ? withGclidTag(sanitizeAdSource(adSource), gclid)
        : withSessionTag(withGclidTag(sanitizeAdSource(adSource), gclid), normalizeSessionType(sessionType)),
      device_token: sanitizePushToken(deviceToken),
      admin_notes: overCapacity
        ? "⚠️ OVER CAPACITY — payment was taken after the slot filled up. Review and contact the customer."
        : "",
    })
    .select("id")
    .single();

  if (error || !data) {
    // Unique index on stripe_session_id means a concurrent caller won the race.
    const { data: retry } = await supabaseAdmin
      .from("bookings")
      .select("id")
      .eq("stripe_session_id", paymentRef)
      .limit(1);
    if (retry && retry.length > 0) {
      return { created: false, bookingId: retry[0].id, overCapacity: false };
    }
    return {
      created: false,
      bookingId: null,
      overCapacity,
      error: error?.message || "Failed to create booking",
    };
  }

  // Best-effort side effects — never let these fail the booking.
  await sendCustomerConfirmation(details).catch(() => {});
  await sendAdminNotification(details, overCapacity).catch(() => {});
  // One stamp per slime maker paid for — a booking for 3 earns 3 stamps.
  await awardLoyaltyStamp(name, email, people).catch(() => {});

  if (discountCode && discountCode.toUpperCase().startsWith("FREE-")) {
    await redeemRewardCode(discountCode, email).catch(() => {});
  }
  if (discountCode) {
    await incrementDiscountUsage(discountCode).catch(() => {});
    await awardReferrerReward(discountCode).catch(() => {});
  }

  // Gift card cover was already deducted from what the customer was charged —
  // redeem it here so the webhook recovery path (customer closed the tab
  // before confirming) can't leave the card unspent.
  if (giftCardCode) {
    await redeemGiftCardCover(giftCardCode, giftCardAmount || totalPrice, data.id).catch(() => {});
  }

  // Google Ads offline conversion — orderId matches the browser tag's
  // transaction_id so the pair dedupes if both delivered.
  if (gclid) {
    await uploadClickConversion({ gclid, value: totalPrice, orderId: paymentRef }).catch(() => {});
  }

  return { created: true, bookingId: data.id, overCapacity };
}

async function isOverCapacity(date: string, timeSlot: string, people: number): Promise<boolean> {
  try {
    const { data: settings } = await supabaseAdmin
      .from("booking_settings")
      .select("slot_capacity, max_daily_bookings")
      .eq("id", 1)
      .single();
    const slotCap = settings?.slot_capacity || 10;
    const maxDaily = settings?.max_daily_bookings || 5;

    const { data: slotBookings } = await supabaseAdmin
      .from("bookings")
      .select("people")
      .eq("date", date)
      .eq("time_slot", timeSlot)
      .eq("payment_status", "paid");
    const slotUsed = (slotBookings || []).reduce((sum: number, b: { people: number }) => sum + b.people, 0);
    if (slotUsed + people > slotCap) return true;

    const { data: dailyBookings } = await supabaseAdmin
      .from("bookings")
      .select("people")
      .eq("date", date)
      .eq("payment_status", "paid")
      .eq("is_party", false)
      .not("stripe_session_id", "like", "%_slot2");
    const dailyUsed = (dailyBookings || []).reduce((sum: number, b: { people: number }) => sum + b.people, 0);
    return dailyUsed + people > maxDaily;
  } catch {
    return false;
  }
}

// Referral codes are discount codes linked to a customer — each confirmed
// use earns the referrer the configured reward (currently always a loyalty
// stamp). Call once per confirmed paid booking/order that used the code.
export async function awardReferrerReward(discountCode: string) {
  // Referrals switch (Settings → Loyalty) — when off, codes already issued
  // still work as plain discounts but no referrer reward is awarded.
  const { data: siteSettings } = await supabaseAdmin
    .from("site_settings").select("referrals_enabled").eq("id", 1).single();
  if (siteSettings && siteSettings.referrals_enabled === false) return;

  const { data: code } = await supabaseAdmin
    .from("discount_codes")
    .select("id, referrer_customer_id, referrer_reward")
    .eq("code", discountCode.trim().toUpperCase())
    .maybeSingle();
  if (!code?.referrer_customer_id || code.referrer_reward !== "loyalty_stamp") return;

  const { data: referrer } = await supabaseAdmin
    .from("customers")
    .select("email, name")
    .eq("id", code.referrer_customer_id)
    .maybeSingle();
  if (!referrer?.email) return;

  await awardLoyaltyStamp(referrer.name || "Customer", referrer.email);
}

// Atomic pending → paid transition. Returns true only for the caller that
// won the race, so the SumUp confirm route and webhook can't both fire
// emails/loyalty/gift-card redemption for the same booking.
export async function claimPendingBooking(bookingId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("bookings")
    .update({ payment_status: "paid" })
    .eq("id", bookingId)
    .eq("payment_status", "pending")
    .select("id");
  return !!(data && data.length > 0);
}

// Increments discount_codes.used_count so max_uses is actually enforced.
// Read-modify-write matches the existing style; the conditional update on
// used_count guards against lost updates.
export async function incrementDiscountUsage(code: string) {
  const { data: disc } = await supabaseAdmin
    .from("discount_codes")
    .select("id, used_count")
    .eq("code", code.trim().toUpperCase())
    .single();
  if (!disc) return;
  await supabaseAdmin
    .from("discount_codes")
    .update({ used_count: (disc.used_count || 0) + 1 })
    .eq("id", disc.id)
    .eq("used_count", disc.used_count || 0);
}

// Gift-card redemption capped at the card's remaining balance — the cover was
// computed when the payment was created, but the card may have been partly
// spent elsewhere since.
export async function redeemGiftCardCover(code: string, cover: number, bookingId: string) {
  const { redeemGiftCard } = await import("@/lib/gift-cards");
  const { data: card } = await supabaseAdmin
    .from("gift_cards")
    .select("balance")
    .eq("code", code.trim().toUpperCase())
    .maybeSingle();
  if (!card || card.balance <= 0) return;
  const amount = Math.min(Number(card.balance), Math.max(0, cover));
  if (amount <= 0) return;
  const red = await redeemGiftCard(code, amount, { bookingId });
  if (!red.success) console.error("Gift card redeem failed:", red.error);
}

// Side effects for a booking row that was created as `pending` by a checkout
// route and has just been verified as paid (SumUp confirm + webhook paths).
// Call only after claimPendingBooking() returns true.
export async function settleExistingBooking(
  booking: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    date: string;
    time_slot: string;
    people: number;
    total_price: number;
    is_party?: boolean | null;
    discount_code?: string | null;
    gift_card_code?: string | null;
    gift_card_amount?: number | null;
    notes?: string | null;
  },
  paymentRef: string,
) {
  const details: BookingDetails = {
    paymentRef,
    name: booking.name,
    email: booking.email,
    phone: booking.phone,
    date: booking.date,
    timeSlot: booking.time_slot,
    people: booking.people,
    totalPrice: booking.total_price,
    isParty: booking.is_party || false,
    discountCode: booking.discount_code,
    sessionType: sessionTypeFromNotes(booking.notes),
  };
  await sendCustomerConfirmation(details).catch(() => {});
  await sendAdminNotification(details, false).catch(() => {});
  await awardLoyaltyStamp(booking.name, booking.email, booking.people).catch(() => {});
  if (booking.discount_code && booking.discount_code.toUpperCase().startsWith("FREE-")) {
    await redeemRewardCode(booking.discount_code, booking.email).catch(() => {});
  }
  if (booking.discount_code) {
    await incrementDiscountUsage(booking.discount_code).catch(() => {});
    await awardReferrerReward(booking.discount_code).catch(() => {});
  }
  if (booking.gift_card_code) {
    await redeemGiftCardCover(
      booking.gift_card_code,
      Number(booking.gift_card_amount) || booking.total_price,
      booking.id,
    ).catch(() => {});
  }
}

export async function sendCustomerConfirmation(d: BookingDetails) {
  const r = getResend();
  if (!r || !(await emailEnabled("booking_confirmation"))) return;
  const ov = await emailTemplates();
  const subject = ov.email_tpl_booking_subject || "Your Slime Studio booking is confirmed!";
  await r.emails.send({
    from: EMAIL_FROM,
    to: d.email,
    subject,
    html: bookingConfirmationHtml({
      name: d.name,
      date: d.date,
      timeSlot: d.timeSlot,
      people: d.people,
      totalPrice: Number(d.totalPrice),
      isParty: d.isParty,
      sessionType: d.isParty ? undefined : normalizeSessionType(d.sessionType),
    }, ov),
  });
  await logEmail(d.email, subject, "booking_confirmation", "sent");
}

export async function sendAdminNotification(d: BookingDetails, overCapacity: boolean) {
  const r = getResend();
  if (!r || !(await emailEnabled("admin_notification"))) return;
  const subject = `${overCapacity ? "⚠️ OVER CAPACITY — " : ""}New Booking — ${d.name} on ${d.date} at ${d.timeSlot}`;
  await r.emails.send({
    from: EMAIL_FROM,
    to: CONTACT_EMAIL,
    subject,
    html: `
      <h2>New Booking Received</h2>
      ${overCapacity ? "<p style=\"color:#c00\"><strong>This booking exceeds the slot/daily capacity.</strong> Payment was taken, so the booking has been recorded — please review it.</p>" : ""}
      <p><strong>Name:</strong> ${escapeHtml(d.name)}</p>
      <p><strong>Email:</strong> ${escapeHtml(d.email)}</p>
      <p><strong>Phone:</strong> ${escapeHtml(d.phone || "Not provided")}</p>
      <p><strong>Date:</strong> ${escapeHtml(d.date)}</p>
      <p><strong>Time:</strong> ${escapeHtml(d.timeSlot)}</p>
      <p><strong>People:</strong> ${d.people}</p>
      ${!d.isParty ? `<p><strong>Session:</strong> ${escapeHtml(sessionTypeSummary(normalizeSessionType(d.sessionType)))}</p>` : ""}
      <p><strong>Total:</strong> £${Number(d.totalPrice).toFixed(2)}</p>
      <p><strong>Payment:</strong> Paid</p>
      ${d.adSource ? `<p style="color:#1877f2"><strong>📣 Source:</strong> ${adSourceLabel(d.adSource)}</p>` : ""}
      <p style="color:#888;font-size:0.85em"><strong>Received:</strong> ${new Date().toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
    `,
  });
  await logEmail(CONTACT_EMAIL, subject, "admin_notification", "sent");
}

export async function awardLoyaltyStamp(name: string, email: string, count = 1) {
  if (count < 1) return;

  const { data: siteSettings } = await supabaseAdmin
    .from("site_settings")
    .select("loyalty_enabled, stamps_per_reward")
    .eq("id", 1)
    .single();

  if (!siteSettings?.loyalty_enabled) return;

  const stampsPerReward = siteSettings.stamps_per_reward || STAMPS_PER_REWARD;
  // Optimistic-concurrency update: two bookings landing at once must not
  // lose stamps. Retry once on a lost race with fresh values.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: card } = await supabaseAdmin
      .from("loyalty_cards")
      .select("id, stamps, total_stamps, rewards_earned, reward_code")
      .eq("email", email.toLowerCase())
      .single();

    if (!card) {
      const rewards = Math.floor(count / stampsPerReward);
      const { data: newCard } = await supabaseAdmin
        .from("loyalty_cards")
        .insert({
          email: email.toLowerCase(),
          name,
          stamps: count % stampsPerReward,
          total_stamps: count,
          rewards_earned: rewards,
          rewards_redeemed: 0,
        })
        .select("id")
        .single();
      if (rewards > 0 && newCard) {
        await generateRewardCode(newCard.id, email, name);
      }
      return;
    }

    const newTotal = card.stamps + count;
    const earnedRewards = Math.floor(newTotal / stampsPerReward);
    const stampCount = newTotal % stampsPerReward;

    const { data: updated } = await supabaseAdmin
      .from("loyalty_cards")
      .update({
        stamps: stampCount,
        total_stamps: card.total_stamps + count,
        rewards_earned: card.rewards_earned + earnedRewards,
        name,
        updated_at: new Date().toISOString(),
      })
      .eq("id", card.id)
      .eq("stamps", card.stamps)
      .eq("total_stamps", card.total_stamps)
      .select("id");

    if (updated && updated.length > 0) {
      if (earnedRewards > 0 && !card.reward_code) {
        await generateRewardCode(card.id, email, name);
      }
      return;
    }
    // Lost the race — loop and re-read.
  }
}
