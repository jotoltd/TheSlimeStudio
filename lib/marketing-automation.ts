import { supabaseAdmin } from "@/lib/supabase";
import { getResend, EMAIL_FROM, emailWrapper, logEmail, escapeHtml } from "@/lib/email";
import { unsubscribedEmails, unsubscribeUrl } from "@/lib/email-marketing";
import { londonISODate } from "@/lib/time-slots";

// Marketing automation sweeps — run daily from /api/cron/expire (vercel.json
// cron, 06:00). Each sweep is best-effort and dedupes via email_logs so a
// re-run never double-sends.

const SITE = "https://theslimestudio.co.uk";

export async function alreadyEmailed(type: string, emails: string[]): Promise<Set<string>> {
  if (emails.length === 0) return new Set();
  const { data } = await supabaseAdmin
    .from("email_logs")
    .select("recipient")
    .eq("type", type)
    .in("recipient", emails);
  return new Set((data || []).map((r: { recipient: string }) => r.recipient.toLowerCase()));
}

export function marketingFooter(email: string) {
  return `<p style="color:#999;font-size:0.75rem;margin-top:28px;">You're receiving this because you've booked or enquired with The Slime Studio. <a href="${unsubscribeUrl(email)}" style="color:#999;">Unsubscribe</a></p>`;
}

export async function sendMarketing(
  type: string,
  subject: string,
  to: { email: string; name?: string }[],
  htmlFor: (r: { email: string; name?: string }) => string
) {
  const r = getResend();
  if (!r) return;
  const unsub = await unsubscribedEmails();
  const done = await alreadyEmailed(type, to.map((t) => t.email));
  for (const rcpt of to) {
    const email = rcpt.email.toLowerCase();
    if (unsub.has(email) || done.has(email)) continue;
    try {
      await r.emails.send({
        from: EMAIL_FROM,
        to: email,
        subject,
        html: emailWrapper(htmlFor({ email, name: rcpt.name }) + marketingFooter(email)),
      });
      await logEmail(email, subject, type, "sent");
    } catch (e) {
      console.error(`[marketing] ${type} send failed for ${email}:`, e);
      await logEmail(email, subject, type, "failed");
    }
  }
}

// 1. Abandoned checkout — SumUp bookings sit as payment_status='pending' once
// the hosted checkout is created. If they're still pending after 2h the
// customer almost certainly didn't finish paying. The 24h expire sweep marks
// them expired, so we target the 2h–20h window.
export async function sendAbandonedCheckoutEmails() {
  const now = Date.now();
  const minAge = new Date(now - 20 * 3600 * 1000).toISOString();
  const maxAge = new Date(now - 2 * 3600 * 1000).toISOString();

  const { data: rows } = await supabaseAdmin
    .from("bookings")
    .select("name, email, date, time_slot, people, total_price, created_at")
    .eq("payment_status", "pending")
    .gte("created_at", minAge)
    .lte("created_at", maxAge);

  const recipients = (rows || [])
    .filter((b) => b.email && !b.email.toLowerCase().includes("test"))
    .map((b) => ({ email: b.email as string, name: b.name as string, _b: b }));

  // Dedupe by email+slot — one nudge per abandoned attempt is enough.
  const seen = new Set<string>();
  const unique = recipients.filter((r) => {
    const k = `${r.email}|${r._b.date}|${r._b.time_slot}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  await sendMarketing(
    "abandoned_checkout",
    "You left a slime session behind — The Slime Studio",
    unique.map(({ email, name }) => ({ email, name })),
    (rcpt) => `
      <h2 style="color:#2b2350;">Still fancy making slime? 🫧</h2>
      <p>Hi ${escapeHtml(rcpt.name || "there")},</p>
      <p>Your booking didn't quite make it through checkout — no payment was taken, so nothing is reserved yet.</p>
      <p style="text-align:center;margin:24px 0;">
        <a href="${SITE}/booking?utm_source=email&utm_medium=automation&utm_campaign=abandoned_checkout" style="background:#ff2d78;color:#fff;padding:12px 28px;border-radius:999px;text-decoration:none;font-weight:600;">Finish your booking</a>
      </p>
      <p style="color:#666;font-size:0.9rem;">Popular slots fill up fast — grab yours while it's going.</p>
    `
  );
}

// 2. Win-back — customers whose last activity (slime session, special event
// or gift-card purchase) was 60–120 days ago. One nudge, once.
export async function sendWinBackEmails() {
  const oldCutoff = new Date();
  oldCutoff.setDate(oldCutoff.getDate() - 60);
  const recentCutoff = new Date();
  recentCutoff.setDate(recentCutoff.getDate() - 120);
  // Booking/event dates are London calendar dates — format the cutoffs in
  // London too, or the 23:00–24:00 BST hour compares against yesterday UTC.
  const oldStr = londonISODate(oldCutoff);
  const recentStr = londonISODate(recentCutoff);

  // Activity sources: session date for bookings, instance date for events,
  // purchase date for gift cards.
  const [{ data: bookings }, { data: evBookings }, { data: cards }] = await Promise.all([
    supabaseAdmin.from("bookings").select("name, email, date").eq("payment_status", "paid"),
    supabaseAdmin.from("special_event_bookings").select("name, email, instance_id").eq("payment_status", "paid"),
    supabaseAdmin.from("gift_cards").select("purchaser_name, purchaser_email, created_at").limit(5000),
  ]);

  const instIds = Array.from(new Set((evBookings || []).map((b) => b.instance_id).filter(Boolean)));
  const instDates = new Map<string, string>();
  if (instIds.length) {
    const { data: insts } = await supabaseAdmin.from("special_event_instances").select("id, date").in("id", instIds);
    for (const i of insts || []) instDates.set(i.id, i.date);
  }

  // Latest activity date per email across all three sources.
  const latest = new Map<string, { name: string; email: string; date: string }>();
  const consider = (email: string | null | undefined, name: string | null | undefined, date: string | null | undefined) => {
    const e = (email || "").toLowerCase();
    if (!e || !date) return;
    const prev = latest.get(e);
    if (!prev || date > prev.date) latest.set(e, { name: name || "there", email: e, date });
  };
  for (const b of bookings || []) consider(b.email, b.name, b.date);
  for (const b of evBookings || []) consider(b.email, b.name, b.instance_id ? instDates.get(b.instance_id) : null);
  for (const g of cards || []) consider(g.purchaser_email, g.purchaser_name, (g.created_at || "").slice(0, 10));

  const recipients = Array.from(latest.values())
    .filter((r) => r.date <= oldStr && r.date >= recentStr)
    .map(({ name, email }) => ({ name, email }));
  await sendMarketing(
    "winback",
    "It's been a while — come make slime again 🫧",
    recipients,
    (r) => `
      <h2 style="color:#2b2350;">We miss you!</h2>
      <p>Hi ${escapeHtml(r.name || "there")},</p>
      <p>It's been a couple of months since your last slime session — the studio's been bubbling away without you.</p>
      <p>New toppings, new colours and plenty of weekend slots going spare. Come and get messy again:</p>
      <p style="text-align:center;margin:24px 0;">
        <a href="${SITE}/booking?utm_source=email&utm_medium=automation&utm_campaign=winback" style="background:#ff2d78;color:#fff;padding:12px 28px;border-radius:999px;text-decoration:none;font-weight:600;">Book a session</a>
      </p>
      <p style="color:#666;font-size:0.9rem;">Not this month? No worries — we'll leave you alone until next time. 😊</p>
    `
  );
}

export async function runMarketingAutomation() {
  await Promise.allSettled([sendAbandonedCheckoutEmails(), sendWinBackEmails()]);
}
