import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { verifySumUpPayment } from "@/lib/payment";
import { activateGiftCardsForPayment } from "@/lib/gift-cards";
import { rateLimited, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

type GiftCardRow = {
  id: string;
  code: string;
  balance: number;
  initial_value: number | null;
  expiry_date: string | null;
  purchaser_name: string | null;
  purchaser_email: string;
  recipient_name: string | null;
  recipient_email: string | null;
  status: string;
};

// Loads every card on a payment (single or cart order), activates any still
// pending, and returns display rows. Activation is idempotent — the webhook
// and this endpoint can race safely.
async function loadOrderCards(paymentRef: string): Promise<GiftCardRow[] | null> {
  const { data: cards } = await supabaseAdmin
    .from("gift_cards")
    .select("id, code, balance, initial_value, expiry_date, purchaser_name, purchaser_email, recipient_name, recipient_email, status")
    .eq("payment_reference", paymentRef)
    .order("created_at", { ascending: true });

  if (!cards || cards.length === 0) return null;

  await activateGiftCardsForPayment(paymentRef);
  return cards;
}

function toResponse(cards: GiftCardRow[]) {
  const giftCards = cards.map((c) => ({
    code: c.code,
    amount: Number(c.initial_value ?? c.balance) || 0,
    expiryDate: c.expiry_date,
    recipientName: c.recipient_name,
    purchaserEmail: c.purchaser_email,
  }));
  return {
    giftCards,
    // Single-card shape kept for older clients.
    giftCard: giftCards[0] ? { ...giftCards[0], amount: giftCards[0].amount } : null,
    total: giftCards.reduce((s, c) => s + c.amount, 0),
  };
}

export async function GET(req: NextRequest) {
  if (rateLimited(`giftcard-success:${clientIp(req)}`, 60, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  }
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("session_id");
  const sumupRef = searchParams.get("ref");

  // SumUp gift card — redirect_url brings the buyer back with the checkout ref
  if (sumupRef) {
    try {
      const verification = await verifySumUpPayment(sumupRef);
      if (!verification.paid) {
        return NextResponse.json({ error: "Payment not completed" }, { status: 400 });
      }
      const cards = await loadOrderCards(sumupRef);
      if (!cards) {
        return NextResponse.json({ error: "Gift card not found" }, { status: 404 });
      }
      return NextResponse.json(toResponse(cards));
    } catch (err) {
      console.error("SumUp gift card success error:", err);
      return NextResponse.json({ error: "Failed to retrieve gift card" }, { status: 500 });
    }
  }

  if (!sessionId) {
    return NextResponse.json({ error: "No session ID provided" }, { status: 400 });
  }

  const stripe = await getStripeAsync();
  if (!stripe) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
      return NextResponse.json({ error: "Payment not completed" }, { status: 400 });
    }

    const cards = await loadOrderCards(session.id);
    if (!cards) {
      return NextResponse.json({ error: "Gift card not found" }, { status: 404 });
    }

    return NextResponse.json(toResponse(cards));
  } catch (err) {
    console.error("Gift card success error:", err);
    return NextResponse.json({ error: "Failed to retrieve gift card" }, { status: 500 });
  }
}
