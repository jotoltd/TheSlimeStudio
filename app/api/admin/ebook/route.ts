import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyToken } from "@/lib/auth";
import { EBOOK_BUCKET } from "@/lib/ebook";
import { EBOOK_CONTENT_KEYS } from "@/lib/ebook-content";

export const runtime = "nodejs";

function checkAdmin(req: NextRequest) {
  const token = req.cookies.get("admin_token")?.value;
  return !!token && !!verifyToken(token);
}

const SETTING_KEYS = [
  "ebook_price",
  "ebook_tagline",
  "ebook_cover_image",
  "ebook_pdf_path",
  ...EBOOK_CONTENT_KEYS,
] as const;
const JSON_KEYS = new Set<string>(EBOOK_CONTENT_KEYS);
const MAX_PDF_BYTES = 20 * 1024 * 1024;

// GET — current eBook settings plus sales stats
export async function GET(req: NextRequest) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [contentRes, ordersRes] = await Promise.all([
    supabaseAdmin.from("site_content").select("key, value").in("key", [...SETTING_KEYS]),
    supabaseAdmin
      .from("shop_orders")
      .select("id, order_number, customer_name, customer_email, total, payment_status, created_at")
      .like("order_number", "EBOOK-%")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const settings: Record<string, string> = {};
  for (const row of contentRes.data || []) settings[row.key] = row.value;

  const orders = ordersRes.data || [];
  const paid = orders.filter((o) => o.payment_status === "paid");
  const revenue = paid.reduce((s, o) => s + Number(o.total || 0), 0);

  return NextResponse.json({
    settings,
    stats: {
      total: orders.length,
      paid: paid.length,
      revenue: Number(revenue.toFixed(2)),
    },
    orders,
  });
}

// PATCH — update eBook settings (price, tagline, cover image)
export async function PATCH(req: NextRequest) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const entries = body?.entries as Record<string, string> | undefined;
  if (!entries || typeof entries !== "object") {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const rows: { key: string; value: string }[] = [];
  for (const key of SETTING_KEYS) {
    if (entries[key] === undefined) continue;
    const value = String(entries[key]).trim();
    if (key === "ebook_price") {
      const p = parseFloat(value);
      if (!Number.isFinite(p) || p <= 0 || p >= 1000) {
        return NextResponse.json({ error: "Price must be a number between £0 and £1000" }, { status: 400 });
      }
      rows.push({ key, value: p.toFixed(2) });
    } else if (JSON_KEYS.has(key)) {
      // Content blocks are stored as JSON arrays — validate shape so a bad
      // payload can't break the sales page (parser falls back anyway, but
      // reject obviously wrong input at the door).
      try {
        const parsed = JSON.parse(value);
        if (!Array.isArray(parsed)) throw new Error("not array");
        rows.push({ key, value: JSON.stringify(parsed) });
      } catch {
        return NextResponse.json({ error: `${key} must be a JSON array` }, { status: 400 });
      }
    } else if (key === "ebook_pdf_path") {
      // Only allow simple filenames inside the private bucket — no paths.
      if (!/^[a-zA-Z0-9._-]+\.pdf$/i.test(value)) {
        return NextResponse.json({ error: "Invalid PDF filename" }, { status: 400 });
      }
      rows.push({ key, value });
    } else {
      if (value.length > 500) {
        return NextResponse.json({ error: `${key} is too long` }, { status: 400 });
      }
      rows.push({ key, value });
    }
  }
  if (rows.length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("site_content").upsert(rows, { onConflict: "key" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// POST — replace the eBook PDF (multipart form field "file")
export async function POST(req: NextRequest) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ error: "File must be a PDF" }, { status: 400 });
  }
  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json({ error: "PDF must be under 20MB" }, { status: 400 });
  }

  const path = `slime-at-home-guide-${Date.now().toString(36)}.pdf`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: upErr } = await supabaseAdmin.storage
    .from(EBOOK_BUCKET)
    .upload(path, buffer, { contentType: "application/pdf", upsert: false });
  if (upErr) return NextResponse.json({ error: `Upload failed: ${upErr.message}` }, { status: 500 });

  const { error: dbErr } = await supabaseAdmin
    .from("site_content")
    .upsert({ key: "ebook_pdf_path", value: path }, { onConflict: "key" });
  if (dbErr) return NextResponse.json({ error: dbErr.message }, { status: 500 });

  return NextResponse.json({ ok: true, path });
}
