import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync } from "@/lib/stripe";
import { verifySumUpPayment } from "@/lib/payment";
import { claimShopOrder } from "@/lib/order-settlement";
import {
  findEbookOrderByPaymentRef,
  findEbookOrderByNumber,
  settleEbookOrder,
  isEbookOrderNumber,
  type EbookOrderRow,
} from "@/lib/ebook";
import { rateLimited, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

async function settleIfPending(order: EbookOrderRow) {
  if (order.payment_status === "paid") {
    return { ok: true, orderNumber: order.order_number, status: "paid" as const };
  }
  const won = await claimShopOrder(order.id);
  if (won) await settleEbookOrder(order);
  return { ok: true, orderNumber: order.order_number, status: "paid" as const };
}

// Called by /ebook and /ebook/success after payment completes. Verifies the
// payment server-side, claims the order (pending → paid, exactly once across
// webhook + this endpoint), and settles it — which sends the download email.
//
// GET  ?session_id=cs_…   Stripe hosted checkout (legacy path)
// GET  ?ref=SLM-EBOOK-…   SumUp hosted checkout
// GET  ?payment_intent=pi_…  Stripe return from a 3DS redirect
// POST { paymentIntentId }   Stripe embedded PaymentElement success
export async function GET(req: NextRequest) {
  if (rateLimited(`ebook-confirm:${clientIp(req)}`, 60, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  }
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("session_id");
  const sumupRef = searchParams.get("ref");
  const paymentIntentId = searchParams.get("payment_intent");

  try {
    if (paymentIntentId) {
      return await confirmIntent(paymentIntentId);
    }

    if (sumupRef) {
      const verification = await verifySumUpPayment(sumupRef);
      if (!verification.paid) {
        return NextResponse.json({ error: "Payment not completed" }, { status: 400 });
      }
      const order = await findEbookOrderByPaymentRef(sumupRef);
      if (!order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }
      return NextResponse.json(await settleIfPending(order));
    }

    if (!sessionId) {
      return NextResponse.json({ error: "No session ID provided" }, { status: 400 });
    }

    const stripe = await getStripeAsync();
    if (!stripe) {
      return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid" || session.metadata?.type !== "ebook") {
      return NextResponse.json({ error: "Payment not completed" }, { status: 400 });
    }

    const orderNumber = session.metadata.ebook_order_number || session.client_reference_id || "";
    let order = isEbookOrderNumber(orderNumber) ? await findEbookOrderByNumber(orderNumber) : null;
    if (!order) order = await findEbookOrderByPaymentRef(session.id);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json(await settleIfPending(order));
  } catch (err) {
    console.error("Ebook confirm error:", err);
    return NextResponse.json({ error: "Failed to confirm order" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (rateLimited(`ebook-confirm:${clientIp(req)}`, 60, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  }
  const { paymentIntentId } = await req.json();
  if (!paymentIntentId || typeof paymentIntentId !== "string") {
    return NextResponse.json({ error: "Missing payment intent ID" }, { status: 400 });
  }
  try {
    return await confirmIntent(paymentIntentId);
  } catch (err) {
    console.error("Ebook confirm error:", err);
    return NextResponse.json({ error: "Failed to confirm order" }, { status: 500 });
  }
}

async function confirmIntent(paymentIntentId: string) {
  const stripe = await getStripeAsync();
  if (!stripe) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
  }

  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (intent.status !== "succeeded" || intent.metadata?.type !== "ebook") {
    return NextResponse.json({ error: "Payment has not been completed" }, { status: 400 });
  }

  const orderNumber = intent.metadata.ebook_order_number || "";
  let order = isEbookOrderNumber(orderNumber)
    ? await findEbookOrderByNumber(orderNumber)
    : await findEbookOrderByPaymentRef(intent.id);
  if (!order) order = await findEbookOrderByPaymentRef(intent.id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json(await settleIfPending(order));
}
