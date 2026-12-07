import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { getCustomerSession } from "@/lib/customer-auth";
import { rateLimited } from "@/lib/rate-limit";
import { generateSpinCode } from "@/lib/spin-prizes";
import { getResend, EMAIL_FROM, logEmail, emailWrapper, escapeHtml } from "@/lib/email";

export const runtime = "nodejs";

const PRIZE_TTL_DAYS = 30;
const MAX_CLAIMS_PER_DAY = 10;

// POST /api/spin/claim — requires a logged-in customer. Mints a single-use
// discount code for every unclaimed winning play on the session, links all
// of the session's plays to the account (so spin history follows them), and
// emails the codes.
export async function POST(req: NextRequest) {
  const session = getCustomerSession(req);
  if (!session) {
    return NextResponse.json({ error: "Please log in or create an account to claim your prize.", loginRequired: true }, { status: 401 });
  }

  if (rateLimited(`spin-claim:${session.sub}`, MAX_CLAIMS_PER_DAY, 24 * 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many claims today — try again tomorrow." }, { status: 429 });
  }

  const { sessionToken } = (await req.json()) as { sessionToken?: string };
  const token = String(sessionToken || "").trim();
  if (!token || token.length > 100) {
    return NextResponse.json({ error: "Missing session token." }, { status: 400 });
  }

  const { data: plays } = await supabaseAdmin
    .from("spin_plays")
    .select("id, prize_label, status, discount_type, discount_value, game")
    .eq("session_token", token)
    .eq("status", "unclaimed")
    .order("created_at", { ascending: true })
    .limit(MAX_CLAIMS_PER_DAY);

  const unclaimed = plays || [];
  if (unclaimed.length === 0) {
    return NextResponse.json({ error: "No unclaimed prizes on this device.", codes: [] });
  }

  const expiresAt = new Date(Date.now() + PRIZE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const minted: { playId: string; label: string; code: string }[] = [];

  for (const play of unclaimed) {
    let code: string | null = null;
    for (let attempt = 0; attempt < 2 && !code; attempt++) {
      const candidate = generateSpinCode();
      const { error } = await supabaseAdmin
        .from("discount_codes")
        .insert({
          code: candidate,
          description: `${play.game === "present" ? "Pressie unwrap" : "Spin to win"} — ${play.prize_label}`,
          discount_type: play.discount_type || "percentage",
          value: play.discount_value ?? 10,
          scope: "both",
          min_spend: 0,
          max_uses: 1,
          expires_at: expiresAt,
          active: true,
          used_count: 0,
          referrer_customer_id: null,
          referrer_reward: null,
        });
      if (!error) code = candidate;
    }
    if (!code) continue;

    await supabaseAdmin
      .from("spin_plays")
      .update({ status: "claimed", customer_id: session.sub, discount_code: code, claimed_at: new Date().toISOString() })
      .eq("id", play.id);
    minted.push({ playId: play.id, label: play.prize_label, code });
  }

  if (minted.length === 0) {
    return NextResponse.json({ error: "Couldn't mint your codes — please try again." }, { status: 500 });
  }

  // Attribute every play on this session (wins and losses) to the account so
  // spin history follows the customer.
  await supabaseAdmin
    .from("spin_plays")
    .update({ customer_id: session.sub })
    .eq("session_token", token)
    .is("customer_id", null);

  // Lifetime stats for this customer.
  const { count: totalPlays } = await supabaseAdmin
    .from("spin_plays")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", session.sub);
  const { count: totalWins } = await supabaseAdmin
    .from("spin_plays")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", session.sub)
    .eq("status", "claimed");

  // One email listing all claimed codes.
  const resend = getResend();
  if (resend) {
    const expiresStr = new Date(Date.now() + PRIZE_TTL_DAYS * 24 * 60 * 60 * 1000)
      .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const codesHtml = minted.map((m) => `
      <div style="background: linear-gradient(135deg, #abf7dc 0%, #ffc4fb 100%); border-radius: 12px; padding: 16px; margin: 12px 0; text-align: center;">
        <p style="margin: 0 0 4px; color: #2b2350; font-size: 0.8rem;">${escapeHtml(m.label)}</p>
        <p style="margin: 0; color: #2b2350; font-size: 1.4rem; font-weight: 700; letter-spacing: 0.08em;">${escapeHtml(m.code)}</p>
      </div>`).join("");
    const subject = minted.length === 1 ? "Your prize is here!" : `Your ${minted.length} prizes are here!`;
    const html = emailWrapper(`
      <h1 style="color: #ff2d78; font-size: 1.5rem; margin-bottom: 16px;">You won!</h1>
      <p style="color: #333; font-size: 1rem; line-height: 1.6;">
        Hi ${escapeHtml(session.name || "there")},
      </p>
      <p style="color: #333; font-size: 1rem; line-height: 1.6;">
        Here ${minted.length === 1 ? "is" : "are"} your Slime Studio discount ${minted.length === 1 ? "code" : "codes"} — enter ${minted.length === 1 ? "it" : "them"} at checkout on bookings or shop orders.
      </p>
      ${codesHtml}
      <p style="color: #333; font-size: 0.9rem; line-height: 1.6;">
        Each code is single-use and expires ${expiresStr}.
      </p>
    `);
    try {
      await resend.emails.send({ from: EMAIL_FROM, to: session.email, subject, html });
      await logEmail(session.email, subject, "spin_prize", "sent");
    } catch (e) {
      console.error("Failed to send spin claim email:", e);
      await logEmail(session.email, subject, "spin_prize", "failed");
    }
  }

  return NextResponse.json({
    codes: minted.map((m) => ({ label: m.label, code: m.code })),
    stats: { played: totalPlays || 0, wins: totalWins || 0 },
  });
}
