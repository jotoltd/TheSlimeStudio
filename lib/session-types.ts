// Bookable session types for standard (non-party, non-event) bookings.
//
// The bookings table has no dedicated session-type column, so the type is
// stored as a "[Session:...]" tag inside `notes` — appended AFTER any
// "[Ad:...]"/"[gclid:...]" tags so parseAdSource (which requires notes to
// start with "[Ad:") keeps working. Every pre-existing booking has no tag
// and is therefore a slime session.

export type SessionType = "slime" | "squishy" | "combo";

export const SESSION_TYPES: readonly SessionType[] = ["slime", "squishy", "combo"];

// Slime & squishy follow booking_settings.price_per_person; the combo is a
// fixed bundle price (£25pp) rather than 2× the single-session price.
export const COMBO_PRICE_PER_PERSON = 25;

export const SESSION_LABELS: Record<SessionType, string> = {
  slime: "Slime Making",
  squishy: "Squishy Making",
  combo: "Slime & Squishy Making",
};

export const SESSION_MINUTES: Record<SessionType, number> = {
  slime: 45,
  squishy: 45,
  combo: 60,
};

const TAG_RE = /\[Session:(slime|squishy|combo)\]/i;

export function normalizeSessionType(value: unknown): SessionType {
  const v = typeof value === "string" ? value.trim().toLowerCase() : value;
  return v === "squishy" || v === "combo" ? v : "slime";
}

// Per-person price. `base` is booking_settings.price_per_person.
export function sessionPricePerPerson(type: SessionType, base: number): number {
  return type === "combo" ? COMBO_PRICE_PER_PERSON : base;
}

export function sessionTypeTag(type: SessionType): string {
  return `[Session:${type}]`;
}

// Appends the session tag to an existing notes string (which may already
// carry [Ad:...]/[gclid:...] tags). Replaces any stale session tag.
export function withSessionTag(notes: string | null | undefined, type: SessionType): string {
  const stripped = (notes || "").replace(TAG_RE, "").replace(/\s{2,}/g, " ").trim();
  return stripped ? `${stripped} ${sessionTypeTag(type)}` : sessionTypeTag(type);
}

export function sessionTypeFromNotes(notes: string | null | undefined): SessionType {
  const m = notes?.match(TAG_RE);
  return m ? normalizeSessionType(m[1].toLowerCase()) : "slime";
}

// Notes with the session tag removed — for display surfaces that show the
// raw notes text (e.g. the admin bookings table).
export function stripSessionTag(notes: string | null | undefined): string {
  return (notes || "").replace(TAG_RE, "").replace(/\s{2,}/g, " ").trim();
}

export function sessionDurationLabel(type: SessionType): string {
  const mins = SESSION_MINUTES[type];
  return mins >= 60 ? `${mins / 60} hour` : `${mins} minutes`;
}

export function sessionTypeSummary(type: SessionType): string {
  return `${SESSION_LABELS[type]} (${sessionDurationLabel(type)})`;
}

// What we call the people doing the session — "slime makers", "squishy
// makers", or plain "participants" for the combo (which is both).
export const SESSION_PARTICIPANTS: Record<SessionType, [string, string]> = {
  slime: ["slime maker", "slime makers"],
  squishy: ["squishy maker", "squishy makers"],
  combo: ["participant", "participants"],
};

export function sessionParticipantLabel(type: SessionType, count: number): string {
  const [singular, plural] = SESSION_PARTICIPANTS[type];
  return count === 1 ? singular : plural;
}

// Admin colour coding — distinct hues per session type so staff can see at a
// glance who's booked slime vs squishy vs the combo.
export const SESSION_BADGE_CLASSES: Record<SessionType, string> = {
  slime: "bg-emerald-100 text-emerald-700",
  squishy: "bg-sky-200 text-sky-800",
  combo: "bg-orange-100 text-orange-700",
};

export const SESSION_CHIP_CLASSES: Record<SessionType, string> = {
  slime: "bg-emerald-200 text-emerald-900",
  squishy: "bg-sky-200 text-sky-900",
  combo: "bg-orange-200 text-orange-900",
};

export const SESSION_ACCENT_CLASSES: Record<SessionType, string> = {
  slime: "border-l-emerald-400",
  squishy: "border-l-sky-400",
  combo: "border-l-orange-400",
};

export const SESSION_ROW_CLASSES: Record<SessionType, string> = {
  slime: "bg-emerald-50",
  squishy: "bg-sky-50",
  combo: "bg-orange-50",
};
