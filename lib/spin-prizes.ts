// Spin-to-win wheel configuration — shared between the API route (which
// picks the prize and mints the discount code) and the wheel UI (which
// renders the segments). Keep weights summing to ~100 for readable odds.

export type SpinSegment = {
  label: string;
  win: boolean;
  discountType?: "percentage" | "fixed";
  value?: number;
  weight: number;
};

export const SPIN_SEGMENTS: SpinSegment[] = [
  { label: "10% OFF", win: true, discountType: "percentage", value: 10, weight: 20 },
  { label: "BETTER LUCK", win: false, weight: 18 },
  { label: "£5 OFF", win: true, discountType: "fixed", value: 5, weight: 20 },
  { label: "15% OFF", win: true, discountType: "percentage", value: 15, weight: 14 },
  { label: "£8 OFF", win: true, discountType: "fixed", value: 8, weight: 10 },
  { label: "20% OFF", win: true, discountType: "percentage", value: 20, weight: 8 },
  { label: "10% OFF", win: true, discountType: "percentage", value: 10, weight: 6 },
  { label: "BETTER LUCK", win: false, weight: 4 },
];

export function pickSpinSegment(): number {
  const total = SPIN_SEGMENTS.reduce((s, seg) => s + seg.weight, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < SPIN_SEGMENTS.length; i++) {
    roll -= SPIN_SEGMENTS[i].weight;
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
