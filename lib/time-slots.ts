// Time-slot helpers shared by the public checkout routes and the customer
// reschedule route. Admin manual bookings are exempt — they may use any
// valid HH:MM time, including out-of-hours.

export const TIME_SLOT_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTimeSlot(slot: unknown): slot is string {
  return typeof slot === "string" && TIME_SLOT_RE.test(slot.trim());
}

export function isValidDateString(date: unknown): date is string {
  if (typeof date !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  // Validate as a UTC calendar date — parsing "YYYY-MM-DDT00:00:00" as local
  // time then round-tripping through toISOString() rejects every valid date
  // on any machine east of UTC (e.g. UK summer time).
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

// "Today" as YYYY-MM-DD in UK time. toISOString() is UTC — on Vercel (UTC
// servers) and in browsers it returns yesterday's date during the BST
// midnight hour (and server-side it never matches UK local at all near
// boundaries). Europe/London is the business timezone.
export function londonISODate(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

// Same, but in the *browser's* local timezone — for client components where
// the admin/customer is in the UK anyway, and it avoids a hydration
// server/client mismatch that a fixed London zone could cause for visitors
// elsewhere.
export function localISODate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// The slot one hour after `slot`, preserving minutes (18:30 → 19:30).
// Returns null when the result would fall on the next day (23:xx starts).
export function nextHourSlot(slot: string): string | null {
  const [h, m] = slot.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const total = h * 60 + m + 60;
  if (total >= 24 * 60) return null;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// The hour after `slot` on `date`, preserving minutes. Wraps past midnight
// into the next calendar day (23:30 on the 5th → 00:30 on the 6th).
// Returns null on invalid input.
export function nextHourSlotWithDate(date: string, slot: string): { date: string; slot: string } | null {
  if (!isValidDateString(date) || !isValidTimeSlot(slot)) return null;
  const [h, m] = slot.split(":").map(Number);
  const total = h * 60 + m + 60;
  const d = new Date(date + "T00:00:00");
  if (total >= 24 * 60) d.setDate(d.getDate() + 1);
  const mins = total % (24 * 60);
  const nextDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { date: nextDate, slot: `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}` };
}
