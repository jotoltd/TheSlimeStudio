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

// Admin-editable colour coding — one hex per session type, stored in
// site_content under SESSION_COLORS_KEY so staff can change them from the
// bookings dashboard. Styles are derived inline (not Tailwind classes) so any
// colour works without a rebuild.
export type SessionColors = Record<SessionType, string>;

export const SESSION_COLOR_DEFAULTS: SessionColors = {
  slime: "#10b981",
  squishy: "#0ea5e9",
  combo: "#f97316",
};

export const SESSION_COLORS_KEY = "session_type_colors";

export function parseSessionColors(raw: string | null | undefined): SessionColors {
  const out: SessionColors = { ...SESSION_COLOR_DEFAULTS };
  try {
    const parsed = JSON.parse(raw || "{}") as Record<string, unknown>;
    for (const t of SESSION_TYPES) {
      const v = parsed?.[t];
      if (typeof v === "string" && /^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
        const h = v.trim();
        out[t] = h.startsWith("#") ? h : `#${h}`;
      }
    }
  } catch {}
  return out;
}

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mixToward(hex: string, target: [number, number, number], amount: number): string {
  const [r, g, b] = hexRgb(hex);
  const m = (c: number, i: number) => Math.round(c + (target[i] - c) * amount);
  return `#${[m(r, 0), m(g, 1), m(b, 2)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const INK_RGB: [number, number, number] = [31, 41, 55];

function textOnTint(hex: string): string {
  return mixToward(hex, INK_RGB, 0.55);
}

export function sessionBadgeStyle(type: SessionType, colors: SessionColors) {
  return { backgroundColor: rgba(colors[type], 0.16), color: textOnTint(colors[type]) };
}

export function sessionChipStyle(type: SessionType, colors: SessionColors) {
  return { backgroundColor: rgba(colors[type], 0.4), color: textOnTint(colors[type]) };
}

export function sessionRowStyle(type: SessionType, colors: SessionColors) {
  return { backgroundColor: rgba(colors[type], 0.08), borderLeftColor: colors[type] };
}
