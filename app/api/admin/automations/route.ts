import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { loadAutomations, saveAutomation, type AutoStep } from "@/lib/email-automations";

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

  return NextResponse.json({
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
