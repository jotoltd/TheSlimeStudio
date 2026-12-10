import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimited } from "@/lib/rate-limit";
import { sendAbandonedFormEmails } from "@/lib/email-automations";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// POST /api/booking-draft — fire-and-forget capture from the booking form once
// a visitor has picked a date, time and entered their email. Upserts one live
// draft per email+slot; also opportunistically sweeps stale drafts so
// abandoned-form reminders go out within minutes instead of waiting for cron.
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(`booking-draft:${ip}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    email?: string; name?: string; date?: string; timeSlot?: string; people?: number;
  };
  const email = String(body.email || "").trim().toLowerCase();
  const date = String(body.date || "").trim();
  const timeSlot = String(body.timeSlot || "").trim().slice(0, 40);
  if (!EMAIL_RE.test(email) || !DATE_RE.test(date) || !timeSlot) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  await supabaseAdmin.from("booking_drafts").upsert(
    {
      email,
      name: String(body.name || "").trim().slice(0, 120) || null,
      date,
      time_slot: timeSlot,
      people: Number.isFinite(body.people) ? Math.max(1, Math.min(30, Math.round(body.people!))) : null,
      updated_at: new Date().toISOString(),
      recovered_at: null, // re-drafting a previously-recovered slot reopens it
    },
    { onConflict: "email,date,time_slot" }
  );

  // Opportunistic sweep — cheap when there are no stale drafts.
  sendAbandonedFormEmails().catch((e) => console.error("Draft sweep error:", e));

  return NextResponse.json({ ok: true });
}
