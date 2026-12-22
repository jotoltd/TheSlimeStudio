import { supabaseAdmin } from "@/lib/supabase";
import { getResend, EMAIL_FROM, emailWrapper, logEmail, escapeHtml } from "@/lib/email";
import { unsubscribedEmails } from "@/lib/email-marketing";
import {
  alreadyEmailed,
  marketingFooter,
  sendAbandonedCheckoutEmails,
  sendWinBackEmails,
} from "@/lib/marketing-automation";
import { generateSpinCode } from "@/lib/spin-prizes";
import { londonISODate } from "@/lib/time-slots";

// Drip automations — each is a series of timed emails triggered by a customer
// action (signup, visit, abandoned form). Config lives in site_content under
// `email_auto_{key}` as JSON { enabled, steps: [{delayHours, subject, heading,
// body, ctaText, ctaUrl, mintCode}] }. Missing/malformed config falls back to
// the defaults below. All sends dedupe via email_logs so the daily cron can
// re-run safely.

const SITE = "https://theslimestudio.co.uk";
export const GOOGLE_REVIEW_URL =
  "https://www.google.com/search?kgmid=/g/11zf4kmrgn&hl=en-GB";

export type AutoStep = {
  delayHours: number;
  subject: string;
  heading: string;
  body: string;
  ctaText?: string;
  ctaUrl?: string;
  mintCode?: boolean; // step 3 of welcome series — mint a 10% code per recipient
  enabled?: boolean; // per-step kill switch — defaults on
};

export type AutomationDef = {
  key: string;
  name: string;
  description: string;
  steps: AutoStep[];
};

export const AUTOMATION_DEFAULTS: AutomationDef[] = [
  {
    key: "welcome",
    name: "Welcome series",
    description: "Sent to new account holders — instant welcome, slime tips after 3 days, 10% off offer after 7 days.",
    steps: [
      {
        delayHours: 0,
        subject: "Welcome to The Slime Studio 🫧",
        heading: "You're in!",
        body: "Thanks for creating a free account. Your details are saved, so booking takes seconds next time.\n\nWe're a hands-on slime studio in Holt, Norfolk — pick a time, get messy, and take your creation home (or let it live with us). Kids love it, adults pretend they don't.",
        ctaText: "Book your first session",
        ctaUrl: "/booking",
      },
      {
        delayHours: 72,
        subject: "Slime secrets from the studio 🧪",
        heading: "Pro tips for maximum messy",
        body: "A few things regulars wish they'd known sooner:\n\n• Book weekday slots for the calmest vibe\n• Aprons are provided but bring old clothes anyway\n• Our signature colours layer beautifully — ask about mixing\n• The shop sells take-home slime if you want to keep the magic going",
        ctaText: "Browse sessions",
        ctaUrl: "/booking",
      },
      {
        delayHours: 168,
        subject: "10% off your first session — just for you",
        heading: "A little welcome gift",
        body: "We'd love to see you in the studio. Here's 10% off your first booking — use the code below at checkout.\n\nIt expires in 30 days, so don't sit on it too long!",
        ctaText: "Claim your discount",
        ctaUrl: "/booking",
        mintCode: true,
      },
    ],
  },
  {
    key: "review",
    name: "Review request",
    description: "Sent the day after a paid visit, asking for a Google review.",
    steps: [
      {
        delayHours: 24,
        subject: "How was your slime session? ⭐",
        heading: "Hope you had a blast!",
        body: "Thanks for visiting The Slime Studio! We hope you left covered in sparkle and grinning.\n\nIf you enjoyed it, a quick Google review helps other families find us — it takes 30 seconds and means the world to a small local business.",
        ctaText: "Leave a review",
        ctaUrl: GOOGLE_REVIEW_URL,
      },
    ],
  },
  {
    key: "abandoned_form",
    name: "Abandoned booking form",
    description: "Sent 4+ hours after someone picks a date, time and enters their email but doesn't pay.",
    steps: [
      {
        delayHours: 4,
        subject: "Your slime session is waiting 🫧",
        heading: "Still thinking about it?",
        body: "You picked {{date}} for {{people}} but didn't quite finish booking — no payment was taken, so the slot isn't reserved yet.\n\nPopular times go fast, so if you still fancy it, now's a good moment to grab it.",
        ctaText: "Finish your booking",
        ctaUrl: "/booking",
      },
    ],
  },
  {
    key: "abandoned_checkout",
    name: "Abandoned checkout",
    description: "Sent when a SumUp checkout is created but payment isn't completed within 2 hours.",
    steps: [
      {
        delayHours: 2,
        subject: "You left a slime session behind — The Slime Studio",
        heading: "Still fancy making slime?",
        body: "Your booking didn't quite make it through checkout — no payment was taken, so nothing is reserved yet.",
        ctaText: "Finish your booking",
        ctaUrl: "/booking",
      },
    ],
  },
  {
    key: "winback",
    name: "Win-back",
    description: "Sent once to customers whose last paid visit was 60–120 days ago.",
    steps: [
      {
        delayHours: 0,
        subject: "It's been a while — come make slime again 🫧",
        heading: "We miss you!",
        body: "It's been a couple of months since your last slime session — the studio's been bubbling away without you.\n\nNew toppings, new colours and plenty of weekend slots going spare. Come and get messy again.",
        ctaText: "Book a session",
        ctaUrl: "/booking",
      },
    ],
  },
];

const CONFIG_PREFIX = "email_auto_";

export type LoadedAutomation = AutomationDef & { enabled: boolean };

function sanitiseStep(raw: unknown, fallback: AutoStep): AutoStep {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (k: string, max: number) => String(r[k] ?? "").slice(0, max);
  return {
    delayHours: Number.isFinite(Number(r.delayHours)) ? Math.max(0, Math.min(24 * 30, Number(r.delayHours))) : fallback.delayHours,
    subject: str("subject", 200) || fallback.subject,
    heading: str("heading", 200) || fallback.heading,
    body: str("body", 5000) || fallback.body,
    ctaText: str("ctaText", 60) || fallback.ctaText,
    ctaUrl: str("ctaUrl", 500) || fallback.ctaUrl,
    mintCode: r.mintCode === undefined ? fallback.mintCode : !!r.mintCode,
    enabled: r.enabled === undefined ? fallback.enabled !== false : !!r.enabled,
  };
}

// Merge stored overrides over defaults. Stored cfg: { enabled?: boolean, steps?: AutoStep[] }
export async function loadAutomations(): Promise<LoadedAutomation[]> {
  const { data } = await supabaseAdmin
    .from("site_content")
    .select("key, value")
    .like("key", `${CONFIG_PREFIX}%`);
  const stored = new Map<string, { enabled?: boolean; steps?: unknown[] }>();
  for (const row of data || []) {
    const key = String(row.key).slice(CONFIG_PREFIX.length);
    try {
      stored.set(key, JSON.parse(row.value));
    } catch { /* ignore malformed */ }
  }
  return AUTOMATION_DEFAULTS.map((def) => {
    const cfg = stored.get(def.key);
    const steps = Array.isArray(cfg?.steps)
      ? def.steps.map((s, i) => sanitiseStep(cfg.steps![i], s))
      : def.steps;
    return { ...def, steps, enabled: cfg?.enabled !== false };
  });
}

export async function automationEnabled(key: string): Promise<boolean> {
  const autos = await loadAutomations();
  return autos.find((a) => a.key === key)?.enabled !== false;
}

export async function saveAutomation(key: string, cfg: { enabled?: boolean; steps?: AutoStep[] }): Promise<boolean> {
  const def = AUTOMATION_DEFAULTS.find((a) => a.key === key);
  if (!def) return false;
  const value = JSON.stringify({
    enabled: cfg.enabled !== false,
    steps: (cfg.steps || def.steps).map((s, i) => sanitiseStep(s, def.steps[i])),
  });
  await supabaseAdmin.from("site_content").upsert(
    { key: `${CONFIG_PREFIX}${key}`, value },
    { onConflict: "key" }
  );
  return true;
}

// --- Rendering ------------------------------------------------------------

// UTM-tag automation CTAs so GA4 can attribute bookings back to each
// automation step (utm_content carries the step index).
export function autoCtaUrl(step: AutoStep, automationKey: string, stepIndex: number): string {
  const base = step.ctaUrl || "/booking";
  const abs = base.startsWith("http") ? base : `${SITE}${base}`;
  try {
    const u = new URL(abs);
    u.searchParams.set("utm_source", "email");
    u.searchParams.set("utm_medium", "automation");
    u.searchParams.set("utm_campaign", automationKey);
    u.searchParams.set("utm_content", `step${stepIndex + 1}`);
    return u.toString();
  } catch {
    return abs;
  }
}

function renderAutoStep(step: AutoStep, rcpt: { email: string; name?: string }, vars: Record<string, string>, automationKey = "", stepIndex = 0): string {
  const name = escapeHtml(rcpt.name || "there");
  let body = step.body;
  for (const [k, v] of Object.entries(vars)) body = body.split(`{{${k}}}`).join(v);
  const paras = body.split(/\n+/).map((p) => `<p style="color:#333;font-size:1rem;line-height:1.6;">${escapeHtml(p).replace(/\{\{name\}\}/g, name)}</p>`).join("");
  const codeBox = vars.code
    ? `<div style="background:linear-gradient(135deg,#abf7dc 0%,#ffc4fb 100%);border-radius:12px;padding:16px;margin:16px 0;text-align:center;"><p style="margin:0;color:#2b2350;font-size:1.4rem;font-weight:700;letter-spacing:0.08em;">${escapeHtml(vars.code)}</p></div>`
    : "";
  const cta = step.ctaText
    ? `<p style="text-align:center;margin:24px 0;"><a href="${autoCtaUrl(step, automationKey, stepIndex)}" style="background:#ff2d78;color:#fff;padding:12px 28px;border-radius:999px;text-decoration:none;font-weight:600;">${escapeHtml(step.ctaText)}</a></p>`
    : "";
  return emailWrapper(`<h2 style="color:#2b2350;">${escapeHtml(step.heading)}</h2><p style="color:#333;font-size:1rem;line-height:1.6;">Hi ${name},</p>${paras}${codeBox}${cta}`);
}

// Mint a single-use 10% welcome code for the offer step.
async function mintWelcomeCode(email: string): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const code = generateSpinCode().replace("SPIN-", "WELCOME-");
    const { error } = await supabaseAdmin.from("discount_codes").insert({
      code,
      description: "Welcome series offer",
      discount_type: "percentage",
      value: 10,
      scope: "both",
      min_spend: 0,
      max_uses: 1,
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      active: true,
      used_count: 0,
      referrer_customer_id: null,
      referrer_reward: null,
    });
    if (!error) return code;
  }
  return null;
}

// Send due steps of one automation to candidates. `typeFor(stepIdx)` gives the
// email_logs dedupe key; `ageHours` decides whether a step is due.
async function runSeries(opts: {
  automation: LoadedAutomation;
  candidates: ({ email: string; name?: string } & Record<string, unknown>)[];
  ageHours: (rcpt: { email: string; name?: string }) => number;
  extraVars?: (rcpt: { email: string; name?: string }) => Promise<Record<string, string>>;
  extraFilter?: (rcpt: { email: string; name?: string }) => Promise<boolean>;
  typePrefix: string;
}) {
  const { automation, candidates, ageHours, extraVars, extraFilter, typePrefix } = opts;
  if (!automation.enabled || candidates.length === 0) return;
  const resend = getResend();
  if (!resend) return;
  const unsub = await unsubscribedEmails();

  for (let i = 0; i < automation.steps.length; i++) {
    const step = automation.steps[i];
    if (step.enabled === false) continue;
    const type = `${typePrefix}_${i}`;
    // 48h upper window: with a daily cron each step becomes due in a ~24h span,
    // so this catches it even if one run is skipped — and stops backfill from
    // dumping every missed step on a customer in a single sweep.
    const due = candidates.filter((c) => {
      const email = c.email.toLowerCase();
      const age = ageHours(c);
      return email && !unsub.has(email) && age >= step.delayHours && age < step.delayHours + 48;
    });
    if (due.length === 0) continue;
    const done = await alreadyEmailed(type, due.map((d) => d.email));
    const to = due.filter((d) => !done.has(d.email.toLowerCase()));
    if (to.length === 0) continue;

    // Pre-mint codes for mintCode steps so htmlFor stays cheap.
    const codes = new Map<string, string>();
    if (step.mintCode) {
      for (const rcpt of to) {
        const code = await mintWelcomeCode(rcpt.email);
        if (code) codes.set(rcpt.email.toLowerCase(), code);
      }
    }

    for (const rcpt of to) {
      const email = rcpt.email.toLowerCase();
      if (extraFilter && !(await extraFilter(rcpt))) continue;
      const vars = (await extraVars?.(rcpt)) || {};
      if (step.mintCode) {
        const code = codes.get(email);
        if (!code) continue;
        vars.code = code;
      }
      const html = renderAutoStep(step, rcpt, vars, automation.key, i) + marketingFooter(email);
      try {
        await resend.emails.send({ from: EMAIL_FROM, to: email, subject: step.subject, html });
        await logEmail(email, step.subject, type, "sent");
      } catch (e) {
        console.error(`[auto:${automation.key}] send failed for ${email}:`, e);
        await logEmail(email, step.subject, type, "failed");
      }
    }
  }
}

// --- Sweeps ----------------------------------------------------------------

// Welcome series — only recent signups (last 8 days covers all 3 steps).
// Step 0 is also fired instantly from the register route; dedupe prevents
// the cron double-sending it.
export async function sendWelcomeSeries() {
  const autos = await loadAutomations();
  const auto = autos.find((a) => a.key === "welcome");
  if (!auto?.enabled) return;
  // 9.5 days covers the latest possible step-2 window (168h delay + 48h).
  const cutoff = new Date(Date.now() - 9.5 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabaseAdmin
    .from("customers")
    .select("email, name, created_at")
    .gte("created_at", cutoff)
    .order("created_at", { ascending: true })
    .limit(1000);
  const candidates = (data || []).filter((c) => c.email);
  const created = new Map(candidates.map((c) => [c.email.toLowerCase(), new Date(c.created_at).getTime()]));
  await runSeries({
    automation: auto,
    candidates,
    ageHours: (c) => (Date.now() - (created.get(c.email.toLowerCase()) || Date.now())) / 3600000,
    typePrefix: "auto_welcome",
  });
}

// Instant welcome (step 0) fired from registration so it lands immediately.
export async function sendWelcomeInstant(email: string, name?: string) {
  const autos = await loadAutomations();
  const auto = autos.find((a) => a.key === "welcome");
  if (!auto?.enabled || auto.steps[0]?.enabled === false) return;
  const step = auto.steps[0];
  const resend = getResend();
  if (!resend) return;
  const unsub = await unsubscribedEmails();
  if (unsub.has(email.toLowerCase())) return;
  const done = await alreadyEmailed("auto_welcome_0", [email]);
  if (done.has(email.toLowerCase())) return;
  const html = renderAutoStep(step, { email, name }, {}, "welcome", 0) + marketingFooter(email);
  try {
    await resend.emails.send({ from: EMAIL_FROM, to: email, subject: step.subject, html });
    await logEmail(email, step.subject, "auto_welcome_0", "sent");
  } catch (e) {
    console.error("[auto:welcome] instant send failed:", e);
    await logEmail(email, step.subject, "auto_welcome_0", "failed");
  }
}

// Review ask — paid bookings whose session date has passed (day after visit).
export async function sendReviewRequests() {
  const autos = await loadAutomations();
  const auto = autos.find((a) => a.key === "review");
  if (!auto?.enabled) return;
  const today = londonISODate();
  const oldest = new Date();
  oldest.setDate(oldest.getDate() - 21);
  // Booking dates are London calendar dates — London-format the cutoffs too.
  const oldestStr = londonISODate(oldest);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = londonISODate(yesterday);

  const { data } = await supabaseAdmin
    .from("bookings")
    .select("name, email, date")
    .eq("payment_status", "paid")
    .gte("date", oldestStr)
    .lte("date", yesterdayStr)
    .limit(2000);

  // Event bookings count as visits too — resolve instance dates so the
  // "day after" logic works the same way.
  const { data: evBookings } = await supabaseAdmin
    .from("special_event_bookings")
    .select("name, email, instance_id, created_at")
    .eq("payment_status", "paid")
    .gte("created_at", new Date(Date.now() - 90 * 86400000).toISOString())
    .limit(2000);
  const instIds = Array.from(new Set((evBookings || []).map((b) => b.instance_id).filter(Boolean)));
  const instDates = new Map<string, string>();
  if (instIds.length) {
    const { data: insts } = await supabaseAdmin
      .from("special_event_instances")
      .select("id, date")
      .in("id", instIds);
    for (const i of insts || []) instDates.set(i.id, i.date);
  }

  // Latest visit per email across both booking types — keep the date so step
  // delays measure from when the visit ended.
  const latest = new Map<string, { email: string; name?: string; _date: string }>();
  const consider = (email: string, name: string | null | undefined, date: string | null | undefined) => {
    const e = (email || "").toLowerCase();
    if (!e || e.includes("test") || !date) return;
    if (date > yesterdayStr || date < oldestStr) return;
    const prev = latest.get(e);
    if (!prev || date > prev._date) latest.set(e, { email: e, name: name || undefined, _date: date });
  };
  for (const b of data || []) consider(b.email, b.name, b.date);
  for (const b of evBookings || []) consider(b.email, b.name, b.instance_id ? instDates.get(b.instance_id) : null);
  const candidates = Array.from(latest.values());

  await runSeries({
    automation: auto,
    candidates,
    // Hours since the day after the session — delayHours=24 lands ~2 days
    // after the visit, inside the 48h step window.
    ageHours: (c) => {
      const d = (c as { _date?: string })._date;
      if (!d) return 0;
      const end = new Date(`${d}T00:00:00`).getTime() + 24 * 3600 * 1000;
      return (Date.now() - end) / 3600000;
    },
    typePrefix: "auto_review",
  });
}

function fmtSlot(date: string, slot: string) {
  try {
    const d = new Date(`${date}T12:00:00`);
    const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    const time = slot.replace(/[^\d:]/g, "").slice(0, 5);
    return `${day} at ${time}`;
  } catch {
    return `${date} ${slot}`;
  }
}

// Abandoned booking form — drafts 4h–72h old with an email that never
// converted into a paid booking for the same slot.
// Throttle for opportunistic sweeps — the function is also fired from public
// routes (availability checks, draft saves) where it could otherwise run on
// every request. 10 minutes per instance is plenty given the 4h delay.
let lastAbandonedSweep = 0;

export async function sendAbandonedFormEmails() {
  const autos = await loadAutomations();
  const auto = autos.find((a) => a.key === "abandoned_form");
  if (!auto?.enabled) return;
  const now = Date.now();
  if (now - lastAbandonedSweep < 10 * 60 * 1000) return;
  lastAbandonedSweep = now;

  const minAge = new Date(now - 72 * 3600 * 1000).toISOString();
  const maxAge = new Date(now - 4 * 3600 * 1000).toISOString();
  const { data: drafts } = await supabaseAdmin
    .from("booking_drafts")
    .select("id, email, name, date, time_slot, people, updated_at")
    .is("recovered_at", null)
    .gte("updated_at", minAge)
    .lte("updated_at", maxAge)
    .limit(500);
  if (!drafts || drafts.length === 0) return;

  // Mark drafts recovered where a paid booking now exists for the same slot.
  // Pull paid bookings in the draft window rather than .in() on every email —
  // the table is small and it keeps the query simple.
  const { data: paid } = await supabaseAdmin
    .from("bookings")
    .select("email, date, time_slot")
    .eq("payment_status", "paid")
    .gte("created_at", minAge);
  const paidKeys = new Set(
    (paid || []).map((b) => `${(b.email || "").toLowerCase()}|${b.date}|${b.time_slot}`)
  );
  const staleIds: string[] = [];
  const live: typeof drafts = [];
  for (const d of drafts) {
    const key = `${(d.email || "").toLowerCase()}|${d.date}|${d.time_slot}`;
    if (paidKeys.has(key)) staleIds.push(d.id);
    else live.push(d);
  }
  if (staleIds.length) {
    await supabaseAdmin.from("booking_drafts").update({ recovered_at: new Date().toISOString() }).in("id", staleIds);
  }

  const candidates = live.map((d) => ({ email: d.email, name: d.name || undefined, _d: d }));
  // Dedupe by email+slot so repeat draft saves don't re-enrol.
  const seen = new Set<string>();
  const unique = candidates.filter((c) => {
    const k = `${c.email.toLowerCase()}|${c._d.date}|${c._d.time_slot}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const resend = getResend();
  if (!resend) return;
  const unsub = await unsubscribedEmails();
  for (let i = 0; i < auto.steps.length; i++) {
    const step = auto.steps[i];
    if (step.enabled === false) continue;
    const type = `auto_abandoned_form_${i}`;
    const done = await alreadyEmailed(type, unique.map((u) => u.email));
    for (const c of unique) {
      const email = c.email.toLowerCase();
      if (unsub.has(email) || done.has(email)) continue;
      if (email.includes("test")) continue;
      const vars = {
        date: fmtSlot(c._d.date, c._d.time_slot),
        people: c._d.people ? `${c._d.people} ${c._d.people === 1 ? "person" : "people"}` : "your group",
      };
      const html = renderAutoStep(step, c, vars, "abandoned_form", i) + marketingFooter(email);
      try {
        await resend.emails.send({ from: EMAIL_FROM, to: email, subject: step.subject, html });
        await logEmail(email, step.subject, type, "sent");
      } catch (e) {
        console.error("[auto:abandoned_form] send failed:", e);
        await logEmail(email, step.subject, type, "failed");
      }
    }
  }
}

// Admin "send test" — renders a step with sample merge fields and emails it
// to the admin so copy can be checked before the automation goes live.
export async function sendAutomationTest(
  key: string,
  step: AutoStep,
  stepIndex: number,
  to: string,
  totalSteps: number
) {
  const resend = getResend();
  if (!resend) throw new Error("Email not configured");
  const vars: Record<string, string> = {
    name: "Sam",
    date: "Sat 15 Dec at 14:00",
    people: "2 people",
    code: "WELCOME-EXAMPLE",
  };
  const rcpt = { email: to, name: "Sam" };
  const html =
    renderAutoStep(step, rcpt, vars, key, stepIndex) +
    `<p style="color:#999;font-size:0.75rem;margin-top:24px;">Test send — automation "${key}" step ${stepIndex + 1} of ${totalSteps}. Merge fields shown with sample values.</p>`;
  const subject = `[TEST] ${step.subject}`;
  await resend.emails.send({ from: EMAIL_FROM, to, subject, html });
  await logEmail(to, subject, "test", "sent");
}

// Master sweep — called by the daily cron (fire-and-forget) and opportunistically
// by /api/booking-draft so abandoned-form nudges go out within minutes.
export async function runAllAutomations() {
  const results = await Promise.allSettled([
    sendWelcomeSeries(),
    sendReviewRequests(),
    sendAbandonedFormEmails(),
    automationEnabled("abandoned_checkout").then((on) => (on ? sendAbandonedCheckoutEmails() : null)),
    automationEnabled("winback").then((on) => (on ? sendWinBackEmails() : null)),
  ]);
  results.forEach((r, i) => {
    if (r.status === "rejected") console.error(`[automations] sweep ${i} failed:`, r.reason);
  });
}
