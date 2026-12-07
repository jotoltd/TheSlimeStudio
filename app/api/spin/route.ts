import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimited, clientIp } from "@/lib/rate-limit";
import { SPIN_CONFIG_KEY, parseSpinSegments, pickSpinSegment, generateSpinCode } from "@/lib/spin-prizes";
import { getResend, EMAIL_FROM, logEmail, emailWrapper, escapeHtml } from "@/lib/email";

export const runtime = "nodejs";

const PRIZE_TTL_DAYS = 30;

export async function POST(req: NextRequest) {
  if (rateLimited(`spin:${clientIp(req)}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many spins. Please try again later." }, { status: 429 });
  }

  // Admin kill-switch — the wheel UI hides itself, but enforce it here too so
  // a direct API call can't mint codes while the feature is off. Same fetch
  // also pulls the editable prize table.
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

  const { email, name } = (await req.json()) as { email?: string; name?: string };
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  // One spin per email per day — the email is the identity, IPs are shared.
  if (rateLimited(`spin-email:${cleanEmail}`, 1, 24 * 60 * 60 * 1000)) {
    return NextResponse.json({ error: "You've already spun today — your code is in your inbox!" }, { status: 429 });
  }

  const segmentIndex = pickSpinSegment(segments);
  const segment = segments[segmentIndex];
  const cleanName = String(name || "").trim().slice(0, 80) || cleanEmail.split("@")[0];

  let code: string | null = null;
  if (segment.win && segment.discountType && segment.value) {
    // Retry once on the astronomically unlikely unique-code collision.
    for (let attempt = 0; attempt < 2 && !code; attempt++) {
      const candidate = generateSpinCode();
      const expiresAt = new Date(Date.now() + PRIZE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabaseAdmin.from("discount_codes").insert({
        code: candidate,
        description: `Spin to win — ${segment.label}`,
        discount_type: segment.discountType,
        value: segment.value,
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
    // If code creation failed, downgrade to a no-win rather than promise a code
    // that doesn't exist.
    if (!code) {
      return NextResponse.json({ error: "Something went wrong — please try again." }, { status: 500 });
    }
  }

  // Record the spin as an enquiry so it shows up in the admin dashboard —
  // doubles as the lead-capture list.
  await supabaseAdmin.from("enquiries").insert({
    name: cleanName,
    email: cleanEmail,
    message: segment.win
      ? `Spin to win — won ${segment.label} (code ${code})`
      : "Spin to win — no win this time",
  });

  if (code) {
    const resend = getResend();
    if (resend) {
      const expiresStr = new Date(Date.now() + PRIZE_TTL_DAYS * 24 * 60 * 60 * 1000)
        .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      const discountText =
        segment.discountType === "percentage"
          ? `${segment.value}% off`
          : `£${segment.value} off`;
      const subject = `You won ${discountText} at The Slime Studio!`;
      const html = emailWrapper(`
        <h1 style="color: #ff2d78; font-size: 1.5rem; margin-bottom: 16px;">You won!</h1>
        <p style="color: #333; font-size: 1rem; line-height: 1.6;">
          Hi ${escapeHtml(cleanName)},
        </p>
        <p style="color: #333; font-size: 1rem; line-height: 1.6;">
          Thanks for spinning the wheel at The Slime Studio — you won
          <strong> ${discountText}</strong> on your next booking or shop order.
        </p>
        <div style="background: linear-gradient(135deg, #abf7dc 0%, #ffc4fb 100%); border-radius: 12px; padding: 20px; margin: 16px 0; text-align: center;">
          <p style="margin: 0 0 4px; color: #2b2350; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em;">Your discount code</p>
          <p style="margin: 0; color: #2b2350; font-size: 1.6rem; font-weight: 700; letter-spacing: 0.08em;">${escapeHtml(code)}</p>
        </div>
        <p style="color: #333; font-size: 0.9rem; line-height: 1.6;">
          Enter this code at checkout — valid for one use, expires ${expiresStr}.
          Good luck!
        </p>
      `);
      try {
        await resend.emails.send({ from: EMAIL_FROM, to: cleanEmail, subject, html });
        await logEmail(cleanEmail, subject, "spin_prize", "sent");
      } catch (e) {
        console.error("Failed to send spin prize email:", e);
        await logEmail(cleanEmail, subject, "spin_prize", "failed");
      }
    }
  }

  return NextResponse.json({
    won: segment.win,
    segment: segmentIndex,
    label: segment.label,
    code,
  });
}
