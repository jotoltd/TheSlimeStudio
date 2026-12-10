"use client";

// Ambient Christmas decorations — falling snow in three depth layers,
// a swaying string of fairy lights with a gold star, twinkling stars and
// a snowdrift with presents along the bottom. Fixed overlay, purely
// visual, rendered by MaintenanceGate when site_settings.theme === "xmas".
// All positions/durations derive from a deterministic hash so SSR markup
// matches the client and there's no hydration mismatch.

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function Snowflake({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {[0, 60, 120].map((a) => (
        <g key={a} transform={`rotate(${a} 12 12)`}>
          <path d="M12 2.5v19" />
          <path d="M12 2.5l-1.8 2.2M12 2.5l1.8 2.2" />
          <path d="M12 21.5l-1.8-2.2M12 21.5l1.8-2.2" />
          <path d="M12 7l-2.6-1.5M12 7l2.6-1.5" />
          <path d="M12 17l-2.6 1.5M12 17l2.6 1.5" />
        </g>
      ))}
    </svg>
  );
}

// Three depth layers — far flakes are tiny, blurred and slow; near flakes
// are big, bright and fast.
const LAYERS = [
  { count: 34, size: [4, 8],   blur: 1.6, opacity: [0.18, 0.4],  dur: [17, 26], sway: 60 },
  { count: 22, size: [7, 13],  blur: 0.7, opacity: [0.35, 0.65], dur: [12, 18], sway: 110 },
  { count: 10, size: [13, 20], blur: 0,   opacity: [0.5, 0.85],  dur: [8, 13],  sway: 160 },
] as const;

const STARS = 12;
const BULBS = 18;
const BULB_COLORS = ["#ef4444", "#fde68a", "#4ade80", "#7dd3fc", "#f9a8d4"];

type Flake = {
  left: number; size: number; duration: number; delay: number;
  sway: number; opacity: number; color: string; blur: number;
};

function buildFlakes(): Flake[] {
  const flakes: Flake[] = [];
  let i = 0;
  for (const layer of LAYERS) {
    for (let j = 0; j < layer.count; j++, i++) {
      flakes.push({
        left: hash(i * 3 + 1) * 100,
        size: layer.size[0] + hash(i * 3 + 2) * (layer.size[1] - layer.size[0]),
        duration: layer.dur[0] + hash(i * 3 + 3) * (layer.dur[1] - layer.dur[0]),
        delay: -(hash(i * 7 + 4) * 30),
        sway: (hash(i * 7 + 5) - 0.5) * 2 * layer.sway,
        opacity: layer.opacity[0] + hash(i * 7 + 6) * (layer.opacity[1] - layer.opacity[0]),
        // Pastel flakes — white would vanish on the light theme
        color: ["#bae6fd", "#fbcfe8", "#a7f3d0", "#fde68a", "#e0f2fe"][Math.floor(hash(i * 11) * 5)],
        blur: layer.blur,
      });
    }
  }
  return flakes;
}

const FLAKES = buildFlakes();

// Bulbs hang on a quadratic swag: wire path M0,0 Q50,36 100,0 in a 100×20
// viewBox, so a point at t has x = t and y = 72·t·(1−t) — converted to %
// of the garland box (height maps the 20-unit viewBox to 100%).
const GARLAND_H = 96; // px

function bulbPos(t: number) {
  return { left: t * 100, top: (72 * t * (1 - t)) / 20 * 100 };
}

const BULB_POINTS = Array.from({ length: BULBS }, (_, i) => {
  const t = i / (BULBS - 1);
  return { ...bulbPos(t), color: BULB_COLORS[i % BULB_COLORS.length], delay: -hash(i * 17 + 3) * 4, dur: 1.8 + hash(i * 17 + 5) * 2.4 };
});

function Present({
  left, right, bottom, scale, body, lid, delay,
}: { left?: string; right?: string; bottom: string; scale: number; body: string; lid: string; delay: string }) {
  return (
    <svg
      className="xmas-gift"
      style={{ left, right, bottom, ["--gift-delay" as string]: delay }}
      width={64 * scale}
      height={72 * scale}
      viewBox="0 0 64 72"
      fill="none"
      aria-hidden="true"
    >
      {/* box body */}
      <rect x="8" y="26" width="48" height="40" rx="4" fill={body} />
      {/* lid */}
      <rect x="4" y="16" width="56" height="14" rx="4" fill={lid} />
      {/* ribbon */}
      <rect x="28" y="16" width="8" height="50" fill="#fde68a" opacity="0.9" />
      {/* bow */}
      <path d="M32 16 C24 6, 12 6, 14 14 C15.5 20, 26 18, 32 16 Z" fill={lid} />
      <path d="M32 16 C40 6, 52 6, 50 14 C48.5 20, 38 18, 32 16 Z" fill={lid} />
      <circle cx="32" cy="15" r="4.5" fill="#fde68a" />
      {/* snow on lid */}
      <ellipse cx="32" cy="15" rx="20" ry="4" fill="#fff" opacity="0.85" />
    </svg>
  );
}

// Holly sprig — three pointed leaves, red berries, brown stem. Used in the
// top corners; the right one is mirrored via CSS.
function Holly({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} width="72" height="72" viewBox="0 0 60 60" fill="none" aria-hidden="true">
      {/* stem */}
      <path d="M30 58 C28 46 30 40 30 32" stroke="#92400e" strokeWidth="2.5" strokeLinecap="round" />
      {/* leaves */}
      <path d="M30 34 C18 16 4 14 7 24 C9 33 21 35 30 34 Z" fill="#15803d" />
      <path d="M30 34 C42 16 56 14 53 24 C51 33 39 35 30 34 Z" fill="#166534" />
      <path d="M30 38 C20 54 8 56 12 47 C14 39 24 37 30 38 Z" fill="#14532d" />
      {/* leaf veins */}
      <path d="M29 33 L12 25 M29 33 L20 47 M31 33 L48 25 M31 33 L40 47" stroke="#052e16" strokeWidth="0.8" opacity="0.5" />
      {/* berries */}
      <circle cx="23" cy="41" r="3.4" fill="#dc2626" />
      <circle cx="30" cy="44" r="3.6" fill="#b91c1c" />
      <circle cx="37" cy="41" r="3.4" fill="#dc2626" />
      <circle cx="22.4" cy="40.2" r="1" fill="#fecaca" />
      <circle cx="29.4" cy="43.2" r="1" fill="#fecaca" />
      <circle cx="36.4" cy="40.2" r="1" fill="#fecaca" />
    </svg>
  );
}

export default function XmasDecor() {
  const stars = Array.from({ length: STARS }, (_, i) => ({
    left: 4 + hash(i * 13 + 2) * 92,
    top: 18 + hash(i * 13 + 3) * 60,
    size: 10 + hash(i * 13 + 4) * 12,
    duration: 2.6 + hash(i * 13 + 5) * 3.4,
    delay: -(hash(i * 13 + 6) * 6),
  }));

  return (
    <div className="xmas-decor" aria-hidden="true">
      {/* Fairy-light garland swagging across the top */}
      <div className="xmas-garland" style={{ height: GARLAND_H }}>
        <svg
          className="xmas-wire"
          viewBox="0 0 100 20"
          preserveAspectRatio="none"
          fill="none"
        >
          <path d="M0,0 Q50,36 100,0" stroke="rgba(245,240,230,0.28)" strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
        </svg>
        {BULB_POINTS.map((b, i) => (
          <span
            key={i}
            className="xmas-bulb"
            style={{
              left: `${b.left}%`,
              top: `${b.top}%`,
              background: b.color,
              color: b.color,
              ["--dur" as string]: `${b.dur}s`,
              ["--delay" as string]: `${b.delay}s`,
            }}
          />
        ))}
        {/* Gold star hanging from the centre of the swag */}
        <span className="xmas-star" style={{ left: "50%", top: `${bulbPos(0.5).top}%` }}>✦</span>
      </div>

      {/* Falling snow — three depth layers */}
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="xmas-snow"
          style={{
            left: `${f.left}%`,
            top: 0,
            color: f.color,
            filter: f.blur ? `blur(${f.blur}px)` : undefined,
            ["--dur" as string]: `${f.duration}s`,
            ["--delay" as string]: `${f.delay}s`,
            ["--sway" as string]: `${f.sway}px`,
            ["--flake-o" as string]: f.opacity,
          }}
        >
          <Snowflake size={f.size} />
        </span>
      ))}

      {/* Twinkling stars scattered through the viewport */}
      {stars.map((s, i) => (
        <span
          key={i}
          className="xmas-twinkle"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            fontSize: s.size,
            ["--dur" as string]: `${s.duration}s`,
            ["--delay" as string]: `${s.delay}s`,
          }}
        >
          ✦
        </span>
      ))}

      {/* Snowdrift glow + presents along the bottom edge */}
      <div className="xmas-drift" />
      <Present left="3%"  bottom="3vh" scale={1.0} body="#b91c1c" lid="#7f1d1d" delay="0s" />
      <Present left="12%" bottom="2vh" scale={0.7} body="#166534" lid="#14532d" delay="-1.4s" />
      <Present right="4%" bottom="3.5vh" scale={0.85} body="#92400e" lid="#78350f" delay="-0.7s" />
      <Present right="13%" bottom="1.8vh" scale={0.55} body="#9d174d" lid="#831843" delay="-2.1s" />
    </div>
  );
}

// Holly sprigs live outside the fixed decor layer so they scroll away with
// the page instead of pinning to the viewport.
export function XmasHolly() {
  return (
    <div className="xmas-holly-wrap" aria-hidden="true">
      <Holly className="xmas-holly xmas-holly-left" />
      <Holly className="xmas-holly xmas-holly-right" />
    </div>
  );
}
