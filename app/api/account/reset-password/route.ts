import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyScopedToken, hashPassword } from "@/lib/auth";
import { createCustomerToken, CUSTOMER_COOKIE, CUSTOMER_SESSION_DAYS } from "@/lib/customer-auth";
import { rateLimited, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (rateLimited(`reset-pw:${clientIp(req)}`, 15, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  const { token, password } = await req.json() as { token?: string; password?: string };
  if (!token || !password || password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  const payload = verifyScopedToken("password-reset", token);
  if (!payload || typeof payload.sub !== "string") {
    return NextResponse.json({ error: "This reset link is invalid or has expired. Please request a new one." }, { status: 400 });
  }

  const { data: customer } = await supabaseAdmin
    .from("customers")
    .select("id, name, email")
    .eq("id", payload.sub)
    .maybeSingle();

  if (!customer || customer.email !== payload.email) {
    return NextResponse.json({ error: "This reset link is invalid or has expired. Please request a new one." }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from("customers")
    .update({ password_hash: hashPassword(password) })
    .eq("id", customer.id);

  if (error) {
    console.error("Password reset failed:", error);
    return NextResponse.json({ error: "Could not update your password. Please try again." }, { status: 500 });
  }

  // Sign them straight in — they just proved inbox access.
  const session = createCustomerToken({ sub: customer.id, email: customer.email, name: customer.name });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CUSTOMER_COOKIE, session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * CUSTOMER_SESSION_DAYS,
    path: "/",
  });
  return res;
}
