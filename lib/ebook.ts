import { supabaseAdmin } from "@/lib/supabase";
import { getSiteContent } from "@/lib/site-content";
import { sendEbookEmail } from "@/lib/email";
import { sendCapiEvent } from "@/lib/capi";
import { sanitizeGclid, uploadClickConversion } from "@/lib/google-ads";

export const EBOOK_PRICE = 19.99;
export const EBOOK_TITLE = "The Slime Studio at Home Guide";
export const EBOOK_BUCKET = "ebook-files";
const EBOOK_PATH = "slime-at-home-guide-x7k2.pdf";

// eBook settings live in site_content so they're editable from the admin
// dashboard without a deploy. Price is always re-read server-side at
// checkout — the client display value is never trusted.
export async function getEbookPrice(): Promise<number> {
  try {
    const c = await getSiteContent();
    const p = parseFloat(c.ebook_price || "");
    return Number.isFinite(p) && p > 0 && p < 1000 ? p : EBOOK_PRICE;
  } catch {
    return EBOOK_PRICE;
  }
}

export async function getEbookPdfPath(): Promise<string> {
  try {
    const c = await getSiteContent();
    const p = (c.ebook_pdf_path || "").trim();
    return p || EBOOK_PATH;
  } catch {
    return EBOOK_PATH;
  }
}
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
};

export function isEbookOrderNumber(orderNumber?: string | null): boolean {
  return !!orderNumber && orderNumber.startsWith("EBOOK-");
}

export async function findEbookOrderByPaymentRef(ref: string): Promise<EbookOrderRow | null> {
  const { data } = await supabaseAdmin
    .from("shop_orders")
    .select("id, order_number, customer_name, customer_email, total, payment_status, stripe_session_id, notes")
    .eq("stripe_session_id", ref)
    .maybeSingle();
  return data && isEbookOrderNumber(data.order_number) ? (data as EbookOrderRow) : null;
}

export async function findEbookOrderByNumber(orderNumber: string): Promise<EbookOrderRow | null> {
  const { data } = await supabaseAdmin
    .from("shop_orders")
    .select("id, order_number, customer_name, customer_email, total, payment_status, stripe_session_id, notes")
    .eq("order_number", orderNumber)
    .maybeSingle();
  return data && isEbookOrderNumber(data.order_number) ? (data as EbookOrderRow) : null;
}

// Post-payment side effects for an ebook order. Call only after
// claimShopOrder() returns true so webhook + success-page races send the
// download email exactly once.
export async function settleEbookOrder(order: EbookOrderRow, opts?: { gclid?: string }) {
  // Attach the PDF directly — instant for the buyer, no link to lose. The
  // signed link stays in the email as a backup (some mail filters strip
  // attachments) and is also the recovery path if they delete the file.
  let downloadUrl = "";
  let attachment: Buffer | null = null;
  const pdfPath = await getEbookPdfPath();
  try {
    const { data: file, error: dlError } = await supabaseAdmin.storage
      .from(EBOOK_BUCKET)
      .download(pdfPath);
    if (dlError) throw dlError;
    attachment = Buffer.from(await file.arrayBuffer());
    const { data, error } = await supabaseAdmin.storage
      .from(EBOOK_BUCKET)
      .createSignedUrl(pdfPath, SIGNED_URL_TTL_SECONDS, { download: "Slime-Studio-at-Home-Guide.pdf" });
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
