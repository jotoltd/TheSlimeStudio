import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { createScopedToken } from "@/lib/auth";
import { isValidEmail } from "@/lib/customer-auth";
import { rateLimited, clientIp } from "@/lib/rate-limit";
import { getResend, EMAIL_FROM, logEmail, emailWrapper, escapeHtml } from "@/lib/email";

export const runtime = "nodejs";

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

function siteOrigin(): string {
  // Same fallback as customer-verification — emails must point at the live
  // site even when the request came from a dev server (which shares the
  // production database, so prod links still work).
  return process.env.NEXT_PUBLIC_SITE_URL || "https://theslimestudio.co.uk";
}

// Always returns ok — the response must not reveal whether the email has an
// account, or this becomes an account-enumeration endpoint.
export async function POST(req: NextRequest) {
  if (rateLimited(`forgot-pw:${clientIp(req)}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  const { email } = await req.json() as { email?: string };
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const { data: customer } = await supabaseAdmin
    .from("customers")
    .select("id, name, email")
    .eq("email", cleanEmail)
    .maybeSingle();

  if (customer) {
    try {
      const token = createScopedToken("password-reset", {
        sub: customer.id,
        email: customer.email,
        exp: Date.now() + RESET_TTL_MS,
      });
      const link = `${siteOrigin()}/account/reset-password?token=${token}`;

      const resend = getResend();
      if (resend) {
        const subject = "Reset your password — The Slime Studio";
        const safeName = escapeHtml(customer.name || "there");
        const html = emailWrapper(`
          <h2 style="font-family:Georgia,serif;color:#2b2350;">Hi ${safeName},</h2>
          <p>We got a request to reset your Slime Studio account password. Click below to choose a new one:</p>
          <p style="text-align:center;margin:28px 0;">
            <a href="${link}" style="background:#7c6bb0;color:#fff;padding:12px 28px;border-radius:999px;text-decoration:none;font-weight:600;">Reset my password</a>
          </p>
          <p style="font-size:0.85rem;color:#666;">This link expires in 1 hour. If the button doesn't work, copy this link into your browser:<br/>${link}</p>
          <p style="font-size:0.85rem;color:#666;">If you didn't request this, you can ignore this email — your password won't change.</p>
        `);
        await resend.emails.send({ from: EMAIL_FROM, to: cleanEmail, subject, html });
        await logEmail(cleanEmail, subject, "password_reset", "sent");
      }
    } catch (e) {
      console.error("Password reset email failed:", e);
      await logEmail(cleanEmail, "Reset your password — The Slime Studio", "password_reset", "failed");
    }
  }

  return NextResponse.json({
    ok: true,
    message: "If an account exists for that email, we've sent a password reset link.",
  });
}
