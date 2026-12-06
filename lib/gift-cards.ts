import { supabaseAdmin } from "@/lib/supabase";
import { sendGiftCardEmail } from "@/lib/email";
import { gclidFromNotes, uploadClickConversion } from "@/lib/google-ads";

/**
 * Flips a pending gift card to active. Only the call that wins the
 * pending → active transition sends the gift-card email, so it is safe to
 * call from both the Stripe webhook and the client confirm endpoint —
 * the email goes out exactly once.
 */
export async function activateGiftCard(code: string, orderId: string) {
  const { data: activated } = await supabaseAdmin
    .from("gift_cards")
    .update({ status: "active" })
    .eq("code", code)
    .eq("status", "pending")
    .select("id");

  if (activated && activated.length > 0) {
    try {
      const { data: gc } = await supabaseAdmin
        .from("gift_cards")
        .select("code, balance, initial_value, expiry_date, purchaser_name, purchaser_email, recipient_name, recipient_email, message")
        .eq("code", code)
        .single();
      if (gc) {
        await sendGiftCardEmail({
          code: gc.code,
          amount: Number(gc.initial_value ?? gc.balance) || 0,
          expiryDate: gc.expiry_date,
          purchaserName: gc.purchaser_name || "there",
          purchaserEmail: gc.purchaser_email,
          recipientName: gc.recipient_name,
          recipientEmail: gc.recipient_email,
          message: gc.message,
        });
      }
    } catch (e) {
      console.error("Failed to send gift card email:", e);
    }
  }

  // Google Ads offline conversion — the card's ad_source carries the
  // gclid; orderId matches the browser tag's transaction_id (card code).
  const { data: card } = await supabaseAdmin
    .from("gift_cards")
    .select("ad_source, initial_value, balance")
    .eq("code", code)
    .single();
  const cardGclid = gclidFromNotes(card?.ad_source);
  if (cardGclid && card) {
    await uploadClickConversion({
      gclid: cardGclid,
      value: Number(card.initial_value ?? card.balance) || 0,
      orderId,
    }).catch(() => {});
  }
}

export const GIFT_CARD_EXPIRY_KEY = "gift_card_expiry_date";

/**
 * Generates a unique SS-XXXXX code. Throws rather than returning a
 * non-unique code — callers fail the purchase instead of issuing a
 * colliding card.
 */
export async function generateGiftCardCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = `SS-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const { data: existing } = await supabaseAdmin
      .from("gift_cards")
      .select("id")
      .eq("code", code)
      .maybeSingle();
    if (!existing) return code;
  }
  throw new Error("Failed to generate unique gift card code");
}

/**
 * Activates every pending gift card sharing a payment_reference (Stripe
 * checkout session id, PaymentIntent id, or SumUp checkout ref). Batches
 * bought in one checkout all carry the same reference. Safe to call from
 * the webhook, the success page, and the client confirm endpoint — each
 * card's pending → active transition fires its email exactly once.
 * Returns the codes that were activated by this call.
 */
export async function activateGiftCardsForPayment(
  paymentRef: string
): Promise<string[]> {
  const { data: pending } = await supabaseAdmin
    .from("gift_cards")
    .select("code")
    .eq("payment_reference", paymentRef)
    .eq("status", "pending");

  const activated: string[] = [];
  for (const card of pending ?? []) {
    // activateGiftCard only sends the email when its own conditional
    // update wins, so repeat calls are harmless.
    await activateGiftCard(card.code, card.code);
    activated.push(card.code);
  }
  return activated;
}

/**
 * Cancels pending gift cards for a payment that will never complete
 * (e.g. Stripe checkout.session.expired). Already-active cards are
 * untouched — their payment did complete.
 */
export async function cancelPendingGiftCards(paymentRef: string) {
  await supabaseAdmin
    .from("gift_cards")
    .update({ status: "cancelled" })
    .eq("payment_reference", paymentRef)
    .eq("status", "pending");
}

/**
 * Resolves the expiry applied to NEW gift-card purchases.
 * site_content.gift_card_expiry_date wins when set to "none" (never expires)
 * or a future date; anything else falls back to 3 months from purchase.
 * Throws if the config can't be read — callers must not silently issue cards
 * with the wrong expiry.
 */
export async function resolveGiftCardExpiry(): Promise<Date | null> {
  const { data, error } = await supabaseAdmin
    .from("site_content")
    .select("value")
    .eq("key", GIFT_CARD_EXPIRY_KEY)
    .maybeSingle();
  if (error) throw new Error(`gift card expiry config lookup failed: ${error.message}`);

  const v = data?.value?.trim();
  if (v === "none") return null;
  if (v) {
    const d = new Date(v);
    if (!isNaN(d.getTime()) && d > new Date()) return d;
  }
  const fallback = new Date();
  fallback.setMonth(fallback.getMonth() + 3);
  return fallback;
}

/**
 * Validates the admin "default expiry for new cards" setting.
 * Returns the value to store ("none" or an ISO date), or null if invalid.
 */
export function normalizeGiftCardExpirySetting(raw: unknown): string | null {
  const v = typeof raw === "string" ? raw.trim() : "";
  if (!v || v === "none") return "none";
  const d = new Date(v);
  if (isNaN(d.getTime()) || d <= new Date()) return null;
  return d.toISOString();
}

export type RedeemResult =
  | { success: true; remainingBalance: number; redeemedAmount: number }
  | { success: false; error: string; status: number };

/**
 * Deducts `amount` from a gift card's balance and records the redemption.
 * Call this directly — do NOT self-fetch /api/gift-card-redeem, which depends
 * on NEXT_PUBLIC_BASE_URL being set (it isn't).
 */
export async function redeemGiftCard(
  code: string,
  amount: number,
  refs: { bookingId?: string; shopOrderId?: string }
): Promise<RedeemResult> {
  if (!code || !amount || amount <= 0) {
    return { success: false, error: "Gift card code and a positive amount are required", status: 400 };
  }
  if (!refs.bookingId && !refs.shopOrderId) {
    return { success: false, error: "Either bookingId or shopOrderId is required", status: 400 };
  }

  const { data: giftCard, error } = await supabaseAdmin
    .from("gift_cards")
    .select("*")
    .eq("code", code.trim().toUpperCase())
    .single();

  if (error || !giftCard) {
    return { success: false, error: "Gift card not found", status: 404 };
  }
  if (giftCard.status !== "active") {
    return { success: false, error: `Gift card is ${giftCard.status}`, status: 400 };
  }
  if (giftCard.expiry_date && new Date(giftCard.expiry_date) < new Date()) {
    return { success: false, error: "Gift card has expired", status: 400 };
  }
  if (giftCard.balance < amount) {
    return { success: false, error: `Insufficient balance. Available: £${giftCard.balance.toFixed(2)}`, status: 400 };
  }

  const newBalance = giftCard.balance - amount;
  // Conditional update on the balance we read — if another redemption beat us
  // to it, zero rows match and we fail instead of overdrawing the card.
  const { data: updated, error: updateError } = await supabaseAdmin
    .from("gift_cards")
    .update({
      balance: newBalance,
      status: newBalance === 0 ? "used" : "active",
      redeemed_at: newBalance === 0 ? new Date().toISOString() : giftCard.redeemed_at,
    })
    .eq("id", giftCard.id)
    .eq("balance", giftCard.balance)
    .select("id");

  if (updateError) {
    console.error("Failed to update gift card balance:", updateError);
    return { success: false, error: "Failed to redeem gift card", status: 500 };
  }
  if (!updated || updated.length === 0) {
    return { success: false, error: "Card balance changed — please try again", status: 409 };
  }

  const { error: redemptionError } = await supabaseAdmin.from("gift_card_redemptions").insert({
    gift_card_id: giftCard.id,
    amount,
    booking_id: refs.bookingId || null,
    shop_order_id: refs.shopOrderId || null,
  });
  if (redemptionError) {
    // Roll the balance back — a spent card with no audit record is worse
    // than a failed checkout retry.
    console.error("Failed to record redemption, restoring balance:", redemptionError);
    const { error: rollbackError } = await supabaseAdmin
      .from("gift_cards")
      .update({
        balance: giftCard.balance,
        status: giftCard.status,
        redeemed_at: giftCard.redeemed_at,
      })
      .eq("id", giftCard.id)
      .eq("balance", newBalance);
    if (rollbackError) {
      console.error("Rollback failed — gift card balance deducted without record:", rollbackError);
    }
    return { success: false, error: "Failed to redeem gift card — please try again", status: 500 };
  }

  return { success: true, remainingBalance: newBalance, redeemedAmount: amount };
}

/**
 * Returns funds to a gift card — used when a paid order/booking is refunded.
 * Credits are capped at initial_value so a card can't be inflated past what
 * was purchased, and recorded as a negative redemption for audit.
 */
export async function creditGiftCard(
  code: string,
  amount: number,
  refs: { bookingId?: string; shopOrderId?: string }
): Promise<{ success: boolean; error?: string }> {
  if (!code || !amount || amount <= 0) {
    return { success: false, error: "Gift card code and a positive amount are required" };
  }

  const { data: giftCard, error } = await supabaseAdmin
    .from("gift_cards")
    .select("id, code, balance, initial_value, status, redeemed_at")
    .eq("code", code.trim().toUpperCase())
    .single();

  if (error || !giftCard) return { success: false, error: "Gift card not found" };

  const cap = Number(giftCard.initial_value) || Infinity;
  const newBalance = Math.min(cap, giftCard.balance + amount);
  if (newBalance <= giftCard.balance) return { success: true }; // already at cap

  // Conditional update — same optimistic-concurrency pattern as redeem.
  const { data: updated, error: updateError } = await supabaseAdmin
    .from("gift_cards")
    .update({
      balance: newBalance,
      status: giftCard.status === "used" ? "active" : giftCard.status,
      redeemed_at: null,
    })
    .eq("id", giftCard.id)
    .eq("balance", giftCard.balance)
    .select("id");

  if (updateError || !updated || updated.length === 0) {
    return { success: false, error: "Failed to credit gift card — balance changed, retry" };
  }

  const { error: redemptionError } = await supabaseAdmin.from("gift_card_redemptions").insert({
    gift_card_id: giftCard.id,
    amount: -amount,
    booking_id: refs.bookingId || null,
    shop_order_id: refs.shopOrderId || null,
  });
  if (redemptionError) {
    // Roll the credit back — an audit-less balance bump is worse.
    await supabaseAdmin
      .from("gift_cards")
      .update({ balance: giftCard.balance, status: giftCard.status, redeemed_at: giftCard.redeemed_at })
      .eq("id", giftCard.id)
      .eq("balance", newBalance);
    return { success: false, error: "Failed to record credit" };
  }

  return { success: true };
}
