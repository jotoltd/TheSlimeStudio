import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { loadAutomations, saveAutomation, sendAutomationTest, type AutoStep } from "@/lib/email-automations";
import { getResend, CONTACT_EMAIL } from "@/lib/email";

export const runtime = "nodejs";

function checkAdmin(req: NextRequest) {
  const token = req.cookies.get("admin_token")?.value;
  return !!token && !!verifyToken(token);
}

// GET — automation defs merged with stored config, plus 30-day send counts
// per step (from email_logs type `auto_{key}_{i}`).
export async function GET(req: NextRequest) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const autos = await loadAutomations();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: logs } = await supabaseAdmin
    .from("email_logs")
    .select("type")
    .or("type.like.auto_%,type.in.(abandoned_checkout,winback)")
    .eq("status", "sent")
    .gte("created_at", since);

  const counts = new Map<string, number>();
  for (const l of logs || []) counts.set(l.type, (counts.get(l.type) || 0) + 1);

  // Live abandoned-form pipeline stats for the hub card.
  const { count: draftsPending } = await supabaseAdmin
    .from("booking_drafts")
    .select("id", { count: "exact", head: true })
    .is("recovered_at", null);

  return NextResponse.json({
    draftsPending: draftsPending || 0,
    automations: autos.map((a) => ({
      key: a.key,
      name: a.name,
      description: a.description,
      enabled: a.enabled,
      steps: a.steps.map((s: AutoStep, i: number) => ({
        ...s,
        // Legacy sweeps log under their bare type (`abandoned_checkout`,
        // `winback`) rather than `auto_{key}_{i}`.
        sent30d:
          counts.get(`auto_${a.key}_${i}`) ||
          (i === 0 ? counts.get(a.key) || 0 : 0),
      })),
    })),
  });
}

// POST { action: "test", key, step?, to? } — send a rendered step to the
// admin (or a given address) so copy can be checked before enabling.
export async function POST(req: NextRequest) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as {
    action?: string; key?: string; step?: number; to?: string;
  };
  if (body.action !== "test" || !body.key) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const resend = getResend();
  if (!resend) return NextResponse.json({ error: "Email not configured" }, { status: 500 });

  const autos = await loadAutomations();
  const auto = autos.find((a) => a.key === body.key);
  if (!auto) return NextResponse.json({ error: "Unknown automation" }, { status: 404 });
  const idx = Math.min(Math.max(0, body.step || 0), auto.steps.length - 1);
  const to = (body.to || CONTACT_EMAIL).trim().toLowerCase();

  try {
    await sendAutomationTest(auto.key, auto.steps[idx], idx, to, auto.steps.length);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Send failed" }, { status: 500 });
  }
}

// PATCH { key, enabled?, steps? } — persist overrides to site_content.
export async function PATCH(req: NextRequest) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    key?: string; enabled?: boolean; steps?: AutoStep[];
  };
  if (!body.key) return NextResponse.json({ error: "Missing key" }, { status: 400 });

  const ok = await saveAutomation(body.key, {
    enabled: body.enabled,
    steps: Array.isArray(body.steps) ? body.steps : undefined,
  });
  if (!ok) return NextResponse.json({ error: "Unknown automation" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
