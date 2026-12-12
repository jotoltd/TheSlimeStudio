import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

// Resend sends Svix-signed webhooks for opens/clicks/bounces. Verified with
// the signing secret captured when the webhook was created (stored in
// site_content as resend_webhook_secret).

async function webhookSecret(): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("site_content")
    .select("value")
    .eq("key", "resend_webhook_secret")
    .single();
  return data?.value || null;
}

function verifySvix(rawBody: string, headers: Headers, secret: string): boolean {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature") || "";
  if (!id || !timestamp || !signatures) return false;

  // Reject replays older than 5 minutes
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (age > 300) return false;

  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = crypto
    .createHmac("sha256", key)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest("base64");

  return signatures.split(" ").some((sig) => {
    const [version, value] = sig.split(",");
    if (version !== "v1" || !value) return false;
    const a = Buffer.from(expected);
    const b = Buffer.from(value);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

// Attribute an engagement event back to its campaign send — email_logs
// records sends as type `campaign:{id}` for that recipient + subject.
async function attributeToCampaign(recipient: string, subject: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("email_logs")
    .select("type")
    .eq("recipient", recipient.toLowerCase())
    .eq("subject", subject)
    .like("type", "campaign:%")
    .order("created_at", { ascending: false })
    .limit(1);
  const type = data?.[0]?.type || "";
  return type.startsWith("campaign:") ? type.slice(9) : null;
}

// Same attribution for automation sends — logged as `auto_{key}_{step}`,
// `abandoned_checkout` or `winback`.
async function attributeToAutomation(recipient: string, subject: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("email_logs")
    .select("type")
    .eq("recipient", recipient.toLowerCase())
    .eq("subject", subject)
    .or("type.like.auto_%,type.in.(abandoned_checkout,winback)")
    .order("created_at", { ascending: false })
    .limit(5);
  // Skip engagement rows (auto_open:…, auto_click:…) — they share the
  // recipient+subject of the send and would attribute to a bogus nested type.
  const type = (data || [])
    .map((r) => r.type || "")
    .find((t) => /^(auto_|abandoned_checkout|winback)/.test(t) && !/^auto_(delivered|open|click|bounce|complaint)(:|$)/.test(t));
  return type || null;
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const secret = await webhookSecret();
  if (!secret || !verifySvix(raw, req.headers, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: { type?: string; data?: { to?: string[]; subject?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }

  const recipient = event.data?.to?.[0]?.toLowerCase();
  const subject = event.data?.subject || "";
  if (!recipient) return NextResponse.json({ ok: true });

  const campaignId = await attributeToCampaign(recipient, subject);
  const autoType = campaignId ? null : await attributeToAutomation(recipient, subject);

  const kind =
    event.type === "email.delivered" ? "delivered" :
    event.type === "email.opened" ? "open" :
    event.type === "email.clicked" ? "click" :
    event.type === "email.bounced" ? "bounce" :
    event.type === "email.complained" ? "complaint" : null;
  if (!kind) return NextResponse.json({ ok: true });

  // Campaign/automation sends keep their prefixed types so per-campaign stats
  // keep working; everything else (booking confirmations, receipts…) logs a
  // bare kind that the dashboard merges onto the matching send row.
  const type = campaignId
    ? `campaign_${kind}:${campaignId}`
    : autoType
      ? `auto_${kind}:${autoType}`
      : kind;

  // Dedupe — Resend fires an event on every open/pixel load. One row per
  // recipient per send keeps the stats accurate without flooding the log.
  const { data: existing } = await supabaseAdmin
    .from("email_logs")
    .select("id")
    .eq("recipient", recipient)
    .eq("type", type)
    .eq("subject", subject)
    .limit(1);
  if (existing?.length) return NextResponse.json({ ok: true });

  await supabaseAdmin.from("email_logs").insert({
    recipient,
    subject,
    type,
    status: "sent",
  });
  return NextResponse.json({ ok: true });
}
