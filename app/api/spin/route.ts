import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimited, clientIp } from "@/lib/rate-limit";
import { SPIN_CONFIG_KEY, parseSpinSegments, pickSpinSegment } from "@/lib/spin-prizes";

export const runtime = "nodejs";

// GET /api/spin?token=<sessionToken> — public pending-claim count for the
// wheel UI (the token is the only credential, stored in the visitor's
// localStorage).
export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get("token") || "";
  if (!token || token.length > 100) {
    return NextResponse.json({ pending: 0, claimed: 0 });
  }
  const { data } = await supabaseAdmin
    .from("spin_plays")
    .select("status")
    .eq("session_token", token);
  const rows = data || [];
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count: todayCount } = await supabaseAdmin
    .from("spin_plays")
    .select("id", { count: "exact", head: true })
    .eq("session_token", token)
    .gte("created_at", dayStart.toISOString());
  return NextResponse.json({
    pending: rows.filter((r: { status: string }) => r.status === "unclaimed").length,
    claimed: rows.filter((r: { status: string }) => r.status === "claimed").length,
    played: rows.length,
    spunToday: (todayCount || 0) > 0,
  });
}

// POST /api/spin — anonymous spin. No email: the wheel records the play
// (with IP + user agent for abuse tracking) and returns the outcome. Winning
// plays stay "unclaimed" until the visitor registers/logs in and claims.
export async function POST(req: NextRequest) {
  if (rateLimited(`spin:${clientIp(req)}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many spins. Please try again later." }, { status: 429 });
  }

  const { sessionToken } = (await req.json()) as { sessionToken?: string };
  const token = String(sessionToken || "").trim();
  if (!token || token.length > 100) {
    return NextResponse.json({ error: "Missing session token." }, { status: 400 });
  }
  // Per-session cap so one browser can't burn the whole prize table in a sitting.
  if (rateLimited(`spin-sess:${token}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "That's enough spins for now — come back later!" }, { status: 429 });
  }

  // Admin kill-switch + editable prize table.
  const { data: flags } = await supabaseAdmin
    .from("site_content")
    .select("key, value")
    .in("key", ["spin_wheel_enabled", SPIN_CONFIG_KEY]);
  const flagMap: Record<string, string> = {};
  (flags || []).forEach((r: { key: string; value: string }) => { flagMap[r.key] = r.value; });
  if (flagMap.spin_wheel_enabled === "false") {
    return NextResponse.json({ error: "The spin wheel is currently unavailable." }, { status: 403 });
  }
  const segments = parseSpinSegments(flagMap[SPIN_CONFIG_KEY]);

  // Hard limit: one spin per session per day (UTC).
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count: todayCount } = await supabaseAdmin
    .from("spin_plays")
    .select("id", { count: "exact", head: true })
    .eq("session_token", token)
    .gte("created_at", dayStart.toISOString());
  if ((todayCount || 0) > 0) {
    return NextResponse.json(
      { error: "You've already had your spin today — come back tomorrow for another chance!" },
      { status: 429 }
    );
  }

  const segmentIndex = pickSpinSegment(segments);
  const segment = segments[segmentIndex];
  const ip = clientIp(req);
  const userAgent = req.headers.get("user-agent")?.slice(0, 300) || null;

  // One claimable prize per session per day: if this token already has a win
  // (unclaimed or claimed) created today, further wins are recorded as "void"
  // so they celebrate on the wheel but can't be claimed.
  let status: string = segment.win ? "unclaimed" : "lost";
  if (segment.win) {
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const { count } = await supabaseAdmin
      .from("spin_plays")
      .select("id", { count: "exact", head: true })
      .eq("session_token", token)
      .in("status", ["unclaimed", "claimed"])
      .gte("created_at", dayStart.toISOString());
    if ((count || 0) > 0) status = "void";
  }

  const { data: play, error } = await supabaseAdmin
    .from("spin_plays")
    .insert({
      session_token: token,
      ip,
      user_agent: userAgent,
      segment_index: segmentIndex,
      prize_label: segment.label,
      // Snapshot the prize at spin time — the admin prize table may change
      // before the visitor claims.
      discount_type: segment.discountType || null,
      discount_value: segment.value ?? null,
      status,
    })
    .select("id")
    .single();

  if (error || !play) {
    console.error("spin_plays insert failed:", error);
    return NextResponse.json({ error: "Something went wrong — please try again." }, { status: 500 });
  }

  return NextResponse.json({
    won: segment.win,
    claimable: segment.win && status === "unclaimed",
    segment: segmentIndex,
    label: segment.label,
    playId: play.id,
  });
}
