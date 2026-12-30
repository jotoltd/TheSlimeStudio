import { NextRequest, NextResponse } from "next/server";
import { getStripeAsync } from "@/lib/stripe";
import { verifySumUpPayment } from "@/lib/payment";
import { claimShopOrder } from "@/lib/order-settlement";
import {
  findEbookOrderByPaymentRef,
  findEbookOrderByNumber,
  settleEbookOrder,
  isEbookOrderNumber,
} from "@/lib/ebook";

export const runtime = "nodejs";

// Called by /ebook/success after Stripe/SumUp redirects back. Verifies the
// payment server-side, claims the order (pending → paid, exactly once across
// webhook + this endpoint), and settles it — which sends the download email.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("session_id");
  const sumupRef = searchParams.get("ref");

  try {
    if (sumupRef) {
      const verification = await verifySumUpPayment(sumupRef);
      if (!verification.paid) {
        return NextResponse.json({ error: "Payment not completed" }, { status: 400 });
      }
      const order = await findEbookOrderByPaymentRef(sumupRef);
      if (!order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }
      if (order.payment_status !== "paid") {
        const won = await claimShopOrder(order.id);
        if (won) await settleEbookOrder(order);
      }
      return NextResponse.json({ ok: true, orderNumber: order.order_number, status: "paid" });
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

    if (order.payment_status !== "paid") {
      const won = await claimShopOrder(order.id);
      if (won) await settleEbookOrder(order);
    }

    return NextResponse.json({ ok: true, orderNumber: order.order_number, status: "paid" });
  } catch (err) {
    console.error("Ebook confirm error:", err);
    return NextResponse.json({ error: "Failed to confirm order" }, { status: 500 });
  }
}
