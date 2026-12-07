import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimited, clientIp } from "@/lib/rate-limit";
import { SPIN_CONFIG_KEY, parseSpinSegments, pickSpinSegment } from "@/lib/spin-prizes";

export const runtime = "nodejs";

const GAME = "present";

// GET /api/present?token=<sessionToken> — pending claims + whether today's
// unwrap has been used. The token is the visitor's localStorage credential.
export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get("token") || "";
  if (!token || token.length > 100) {
    return NextResponse.json({ pending: 0, claimed: 0 });
  }
  const [{ data }, { data: flag }] = await Promise.all([
    supabaseAdmin
      .from("spin_plays")
      .select("status")
      .eq("session_token", token)
      .eq("game", GAME),
    supabaseAdmin
      .from("site_content")
      .select("value")
      .eq("key", "present_game_enabled")
      .maybeSingle(),
  ]);
  const rows = data || [];
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count: todayCount } = await supabaseAdmin
    .from("spin_plays")
    .select("id", { count: "exact", head: true })
    .eq("session_token", token)
    .eq("game", GAME)
    .gte("created_at", dayStart.toISOString());
  return NextResponse.json({
    pending: rows.filter((r: { status: string }) => r.status === "unclaimed").length,
    claimed: rows.filter((r: { status: string }) => r.status === "claimed").length,
    played: rows.length,
    unwrappedToday: (todayCount || 0) > 0,
    enabled: !flag || flag.value !== "false",
  });
}

// POST /api/present — anonymous unwrap. One per session per day (UTC); the
// outcome uses the same admin-editable prize table as the spin wheel.
export async function POST(req: NextRequest) {
  if (rateLimited(`present:${clientIp(req)}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  const { sessionToken } = (await req.json()) as { sessionToken?: string };
  const token = String(sessionToken || "").trim();
  if (!token || token.length > 100) {
    return NextResponse.json({ error: "Missing session token." }, { status: 400 });
  }

  // Admin kill-switch.
  const { data: flag } = await supabaseAdmin
    .from("site_content")
    .select("value")
    .eq("key", "present_game_enabled")
    .maybeSingle();
  if (flag && flag.value === "false") {
    return NextResponse.json({ error: "This game is currently unavailable." }, { status: 403 });
  }

  // Hard limit: one unwrap per session per day (UTC).
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count: todayCount } = await supabaseAdmin
    .from("spin_plays")
    .select("id", { count: "exact", head: true })
    .eq("session_token", token)
    .eq("game", GAME)
    .gte("created_at", dayStart.toISOString());
  if ((todayCount || 0) > 0) {
    return NextResponse.json(
      { error: "You've already unwrapped a pressie today — come back tomorrow!" },
      { status: 429 }
    );
  }

  const { data: cfg } = await supabaseAdmin
    .from("site_content")
    .select("value")
    .eq("key", SPIN_CONFIG_KEY)
    .maybeSingle();
  const segments = parseSpinSegments(cfg?.value);

  const segmentIndex = pickSpinSegment(segments);
  const segment = segments[segmentIndex];
  const ip = clientIp(req);
  const userAgent = req.headers.get("user-agent")?.slice(0, 300) || null;

  const { data: play, error } = await supabaseAdmin
    .from("spin_plays")
    .insert({
      session_token: token,
      game: GAME,
      ip,
      user_agent: userAgent,
      segment_index: segmentIndex,
      prize_label: segment.label,
      discount_type: segment.discountType || null,
      discount_value: segment.value ?? null,
      status: segment.win ? "unclaimed" : "lost",
    })
    .select("id")
    .single();

  if (error || !play) {
    console.error("present play insert failed:", error);
    return NextResponse.json({ error: "Something went wrong — please try again." }, { status: 500 });
  }

  return NextResponse.json({
    won: segment.win,
    claimable: segment.win,
    label: segment.label,
    playId: play.id,
  });
}
