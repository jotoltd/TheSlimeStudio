// Spin-to-win wheel configuration — shared between the API route (which
// picks the prize and mints the discount code), the wheel UI (which renders
// the segments), and the admin editor (which saves custom segments to
// site_content.spin_prizes as JSON).

export type SpinSegment = {
  label: string;
  win: boolean;
  discountType?: "percentage" | "fixed";
  value?: number;
  weight: number;
};

export const SPIN_CONFIG_KEY = "spin_prizes";
export const MAX_SPIN_SEGMENTS = 12;

// ~24% win rate — one spin per visitor per day, so losses must dominate or
// every winner costs real money.
export const SPIN_SEGMENTS_DEFAULT: SpinSegment[] = [
  { label: "10% OFF", win: true, discountType: "percentage", value: 10, weight: 5 },
  { label: "BETTER LUCK", win: false, weight: 28 },
  { label: "£5 OFF", win: true, discountType: "fixed", value: 5, weight: 5 },
  { label: "15% OFF", win: true, discountType: "percentage", value: 15, weight: 3 },
  { label: "£10 OFF", win: true, discountType: "fixed", value: 10, weight: 1 },
  { label: "20% OFF", win: true, discountType: "percentage", value: 20, weight: 1 },
  { label: "10% OFF", win: true, discountType: "percentage", value: 10, weight: 2 },
  { label: "BETTER LUCK", win: false, weight: 25 },
];

// Parse + sanitise a stored prize table. Anything malformed falls back to
// defaults rather than breaking the wheel.
export function parseSpinSegments(raw: string | null | undefined): SpinSegment[] {
  if (!raw) return SPIN_SEGMENTS_DEFAULT;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SPIN_SEGMENTS_DEFAULT;
    const clean: SpinSegment[] = [];
    for (const item of parsed.slice(0, MAX_SPIN_SEGMENTS)) {
      if (!item || typeof item !== "object") continue;
      const label = String((item as Record<string, unknown>).label || "").trim().slice(0, 24);
      const weight = Number((item as Record<string, unknown>).weight);
      if (!label || !Number.isFinite(weight) || weight <= 0) continue;
      const win = !!(item as Record<string, unknown>).win;
      const discountType = (item as Record<string, unknown>).discountType;
      const value = Number((item as Record<string, unknown>).value);
      const hasDiscount =
        (discountType === "percentage" || discountType === "fixed") &&
        Number.isFinite(value) && value > 0;
      clean.push({
        label,
        // A "win" without a valid discount can't mint a code — demote it to a
        // losing segment so nobody is promised a prize that doesn't exist.
        win: win && hasDiscount,
        weight: Math.min(weight, 1000),
        ...(win && hasDiscount ? { discountType, value: Math.min(value, 10000) } : {}),
      });
    }
    // Need at least one winnable and one losing segment for the wheel to make sense.
    if (clean.length < 2 || !clean.some((s) => s.win) || !clean.some((s) => !s.win)) {
      return SPIN_SEGMENTS_DEFAULT;
    }
    return clean;
  } catch {
    return SPIN_SEGMENTS_DEFAULT;
  }
}

export function pickSpinSegment(segments: SpinSegment[]): number {
  const total = segments.reduce((s, seg) => s + seg.weight, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < segments.length; i++) {
    roll -= segments[i].weight;
    if (roll < 0) return i;
  }
  return 0;
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateSpinCode(): string {
  let code = "SPIN-";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}
