import { supabaseAdmin } from "@/lib/supabase";
import { sendEbookEmail } from "@/lib/email";
import { sendCapiEvent } from "@/lib/capi";
import { redeemGiftCard } from "@/lib/gift-cards";
import { sanitizeGclid, uploadClickConversion } from "@/lib/google-ads";

export const EBOOK_PRICE = 19.99;
export const EBOOK_TITLE = "The Slime Studio at Home Guide";
const EBOOK_BUCKET = "ebook-files";
const EBOOK_PATH = "slime-at-home-guide-x7k2.pdf";
// Signed links last a week — long enough to download, short enough that a
// forwarded email doesn't become a permanently-shared copy.
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7;

export type EbookOrderRow = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  total: number;
  payment_status: string;
  stripe_session_id?: string | null;
  notes?: string | null;
  gift_card_code?: string | null;
  gift_card_cover?: number | null;
};

const ORDER_SELECT = "id, order_number, customer_name, customer_email, total, payment_status, stripe_session_id, notes, gift_card_code, gift_card_cover";

export function isEbookOrderNumber(orderNumber?: string | null): boolean {
  return !!orderNumber && orderNumber.startsWith("EBOOK-");
}

export async function findEbookOrderByPaymentRef(ref: string): Promise<EbookOrderRow | null> {
  const { data } = await supabaseAdmin
    .from("shop_orders")
    .select(ORDER_SELECT)
    .eq("stripe_session_id", ref)
    .maybeSingle();
  return data && isEbookOrderNumber(data.order_number) ? (data as EbookOrderRow) : null;
}

export async function findEbookOrderByNumber(orderNumber: string): Promise<EbookOrderRow | null> {
  const { data } = await supabaseAdmin
    .from("shop_orders")
    .select(ORDER_SELECT)
    .eq("order_number", orderNumber)
    .maybeSingle();
  return data && isEbookOrderNumber(data.order_number) ? (data as EbookOrderRow) : null;
}

// Server-side gift card validation for ebook checkout — the client sends only
// the code; the cover amount is always computed from the card's live balance
// so a tampered request can't inflate the discount.
export async function ebookGiftCardCover(
  code: string
): Promise<{ code: string; cover: number; balance: number } | { error: string }> {
  const clean = code.trim().toUpperCase();
  if (!clean) return { error: "Missing gift card code" };

  const { data: card } = await supabaseAdmin
    .from("gift_cards")
    .select("balance, status, expiry_date")
    .eq("code", clean)
    .maybeSingle();

  if (!card) return { error: "Gift card not found" };
  if (card.status !== "active") return { error: `Gift card is ${card.status}` };
  if (card.expiry_date && new Date(card.expiry_date) < new Date()) {
    return { error: "Gift card has expired" };
  }
  const balance = Number(card.balance) || 0;
  if (balance <= 0) return { error: "Gift card has no balance left" };
  return { code: clean, cover: Math.min(balance, EBOOK_PRICE), balance };
}

// Post-payment side effects for an ebook order. Call only after
// claimShopOrder() returns true so webhook + success-page races send the
// download email exactly once.
export async function settleEbookOrder(order: EbookOrderRow, opts?: { gclid?: string }) {
  // Redeem the gift-card cover computed at checkout — capped by the card's
  // remaining balance in case it was partly spent elsewhere since.
  if (order.gift_card_code) {
    try {
      const cover = Number(order.gift_card_cover) || 0;
      if (cover > 0) {
        const red = await redeemGiftCard(order.gift_card_code, cover, { shopOrderId: order.id });
        if (!red.success) console.error("Ebook gift card redeem failed:", red.error);
      }
    } catch (e) {
      console.error("Failed to redeem ebook gift card:", e);
    }
  }

  // Attach the PDF directly — instant for the buyer, no link to lose. The
  // signed link stays in the email as a backup (some mail filters strip
  // attachments) and is also the recovery path if they delete the file.
  let downloadUrl = "";
  let attachment: Buffer | null = null;
  try {
    const { data: file, error: dlError } = await supabaseAdmin.storage
      .from(EBOOK_BUCKET)
      .download(EBOOK_PATH);
    if (dlError) throw dlError;
    attachment = Buffer.from(await file.arrayBuffer());
    const { data, error } = await supabaseAdmin.storage
      .from(EBOOK_BUCKET)
      .createSignedUrl(EBOOK_PATH, SIGNED_URL_TTL_SECONDS, { download: "Slime-Studio-at-Home-Guide.pdf" });
    if (error) throw error;
    downloadUrl = data.signedUrl;
  } catch (e) {
    console.error("Ebook file fetch failed:", e);
  }

  try {
    await sendEbookEmail({
      name: order.customer_name,
      email: order.customer_email,
      orderNumber: order.order_number,
      downloadUrl,
      attachment,
    });
  } catch (e) {
    console.error("Ebook email failed:", e);
  }

  const gclid = sanitizeGclid(opts?.gclid) || gclidFromEbookNotes(order.notes);
  if (gclid) {
    await uploadClickConversion({ gclid, value: order.total, orderId: order.order_number }).catch(() => {});
  }

  await sendCapiEvent({
    eventName: "Purchase",
    eventId: order.order_number,
    email: order.customer_email,
    name: order.customer_name,
    value: order.total,
    sourceUrl: "https://theslimestudio.co.uk/ebook",
  }).catch(() => {});
}

function gclidFromEbookNotes(notes?: string | null): string | undefined {
  const m = notes?.match(/\[gclid:([^\]]+)\]/i);
  return m?.[1];
}
