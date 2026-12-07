"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  SPIN_CONFIG_KEY,
  SPIN_SEGMENTS_DEFAULT,
  parseSpinSegments,
  type SpinSegment,
} from "@/lib/spin-prizes";

// Don't interrupt transactional flows or admin areas.
const HIDDEN_PREFIXES = ["/admin", "/api", "/dashboard", "/booking", "/account", "/gift-card", "/shop", "/subscribe", "/loyalty"];
const AUTO_OPEN_MS = 8000;
const SPIN_MS = 4200;

const SEGMENT_COLORS = ["#ff2d78", "#64d8ec", "#e0b0ff", "#abf7dc", "#f2734c", "#cbbfe3"];
const LOSE_COLOR = "#d9d9e6";

function segmentPoint(cx: number, cy: number, r: number, screenDeg: number) {
  const rad = (screenDeg * Math.PI) / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}

function wedgePath(i: number, count: number, cx: number, cy: number, r: number) {
  const step = 360 / count;
  const a0 = i * step;
  const a1 = (i + 1) * step;
  const p0 = segmentPoint(cx, cy, r, a0);
  const p1 = segmentPoint(cx, cy, r, a1);
  const largeArc = step > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Z`;
}

// Long labels split onto two lines along the wedge's radial axis.
function labelLines(label: string): string[] {
  if (label.length > 9 && label.includes(" ")) {
    const idx = label.lastIndexOf(" ");
    return [label.slice(0, idx), label.slice(idx + 1)];
  }
  return [label];
}

type SpinResult = {
  won: boolean;
  segment: number;
  label: string;
  code: string | null;
};

export default function SpinWheel() {
  const pathname = usePathname();
  const hidden = HIDDEN_PREFIXES.some((p) => pathname.startsWith(p));

  const [open, setOpen] = useState(false);
  // Admin-controlled flags + prize table in site_content. null = not loaded
  // yet — render nothing until we know, so a disabled wheel never flashes.
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [autopopup, setAutopopup] = useState(true);
  const [segments, setSegments] = useState<SpinSegment[]>(SPIN_SEGMENTS_DEFAULT);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phase, setPhase] = useState<"form" | "spinning" | "result">("form");
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Load admin flags + prize config — fail open so a hiccup never hides it.
  useEffect(() => {
    if (hidden) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from("site_content")
          .select("key, value")
          .in("key", ["spin_wheel_enabled", "spin_wheel_autopopup", SPIN_CONFIG_KEY]);
        if (cancelled) return;
        const map: Record<string, string> = {};
        (data || []).forEach((r: { key: string; value: string }) => { map[r.key] = r.value; });
        setEnabled(map.spin_wheel_enabled !== "false");
        setAutopopup(map.spin_wheel_autopopup !== "false");
        setSegments(parseSpinSegments(map[SPIN_CONFIG_KEY]));
      } catch {
        if (!cancelled) setEnabled(true);
      }
    })();
    return () => { cancelled = true; };
  }, [hidden]);

  // Auto-open once per visitor, a few seconds after landing.
  useEffect(() => {
    if (hidden || enabled !== true || !autopopup) return;
    try {
      if (localStorage.getItem("spinWheelShown")) return;
      localStorage.setItem("spinWheelShown", "1");
    } catch {}
    const t = setTimeout(() => setOpen(true), AUTO_OPEN_MS);
    return () => clearTimeout(t);
  }, [hidden, enabled, autopopup]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  if (hidden || enabled !== true) return null;

  const count = segments.length;
  const step = 360 / count;
  const fsScale = count > 8 ? 0.8 : 1;

  async function handleSpin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    setPhase("spinning");
    try {
      const res = await fetch("/api/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), name: name.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong — please try again.");
        setPhase("form");
        return;
      }
      // Rotate so the winning segment's centre lands under the pointer (top).
      // Segment i centre sits at screen-angle i*step+step/2 clockwise from
      // top; content moves clockwise by `rotation`, so the final rotation
      // must be ≡ -(centre - jitter) (mod 360). Account for the current
      // rotation's remainder — after the first spin it isn't a multiple of 360.
      const centre = data.segment * step + step / 2;
      const jitter = Math.random() * (step * 0.35) - step * 0.175;
      const offset = (((360 - centre + jitter) % 360) + 360) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (((offset - currentMod) % 360) + 360) % 360;
      const target = rotation + 360 * 5 + delta;
      setRotation(target);
      setResult(data as SpinResult);
      setTimeout(() => setPhase("result"), SPIN_MS + 150);
    } catch {
      setError("Something went wrong — please try again.");
      setPhase("form");
    }
  }

  async function copyCode() {
    if (!result?.code) return;
    try {
      await navigator.clipboard.writeText(result.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <>
      {/* Floating trigger */}
      {!open && (
        <button
          onClick={() => { setOpen(true); setPhase("form"); setResult(null); setError(""); }}
          className="fixed bottom-24 md:bottom-6 right-4 md:right-6 z-[800] flex items-center gap-2 bg-hot-pink text-on-accent font-display font-semibold text-[0.9rem] pl-4 pr-5 py-3.5 rounded-full shadow-lg hover:scale-105 active:scale-95 transition-transform"
          aria-label="Spin to win a discount"
        >
          <span className="text-lg" aria-hidden="true">🎡</span>
          Spin to Win
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[1100] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Spin to win">
          <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative bg-white rounded-[24px] shadow-2xl w-full max-w-md p-6 md:p-8 text-center max-h-[90dvh] overflow-y-auto">
            <button
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-ink/5 hover:bg-ink/10 grid place-items-center text-ink/60 text-lg"
              aria-label="Close"
            >
              ✕
            </button>

            <h2 className="font-display text-[1.5rem] md:text-[1.8rem] text-ink mb-1">
              Spin to Win!
            </h2>
            <p className="text-ink-soft text-[0.85rem] mb-5">
              Enter your email for a chance at discounts on bookings &amp; shop orders.
            </p>

            {/* Wheel */}
            <div className="relative w-56 h-56 md:w-64 md:h-64 mx-auto mb-5">
              {/* pointer */}
              <div className="absolute left-1/2 -translate-x-1/2 -top-1 z-10 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-hot-pink drop-shadow" />
              <div
                className="w-full h-full rounded-full shadow-inner border-4 border-white overflow-hidden"
                style={{ transform: `rotate(${rotation}deg)`, transition: phase === "spinning" || phase === "result" ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.15, 1)` : "none" }}
              >
                <svg viewBox="0 0 200 200" className="w-full h-full">
                  {segments.map((seg, i) => (
                    <path
                      key={i}
                      d={wedgePath(i, count, 100, 100, 98)}
                      fill={seg.win ? SEGMENT_COLORS[i % SEGMENT_COLORS.length] : LOSE_COLOR}
                    />
                  ))}
                  {segments.map((seg, i) => {
                    const m = i * step + step / 2;
                    // Lay the label along the wedge's radial axis; flip the
                    // bottom half 180° so nothing renders upside down.
                    const rot = m > 90 && m < 270 ? m + 180 : m;
                    const lines = labelLines(seg.label);
                    // Two-line labels stack along the radius — outer first so
                    // the first word reads on top.
                    const radii = lines.length === 2 ? [74, 58] : [66];
                    const baseSize = seg.win && seg.label.includes("%") ? 11 : seg.win ? 9 : 8;
                    return lines.map((line, li) => {
                      const p = segmentPoint(100, 100, radii[li], m);
                      return (
                        <text
                          key={`t${i}-${li}`}
                          x={p.x}
                          y={p.y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          transform={`rotate(${rot} ${p.x} ${p.y})`}
                          fontSize={baseSize * fsScale}
                          fontWeight={700}
                          fill={seg.win ? "#fff" : "#8a8a9e"}
                          style={{ fontFamily: "inherit", letterSpacing: "0.02em" }}
                        >
                          {line}
                        </text>
                      );
                    });
                  })}
                  <circle cx="100" cy="100" r="14" fill="#fff" stroke="#ff2d78" strokeWidth="3" />
                </svg>
              </div>
              <div className="absolute inset-0 grid place-items-center pointer-events-none">
                <Image
                  src="/images/logo.png"
                  alt="The Slime Studio"
                  width={40}
                  height={40}
                  className="w-8 h-8 md:w-9 md:h-9 rounded-full object-cover"
                />
              </div>
            </div>

            {phase === "form" && (
              <form onSubmit={handleSpin} className="space-y-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-ink/10 text-ink text-[0.95rem] focus:border-hot-pink focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address *"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-ink/10 text-ink text-[0.95rem] focus:border-hot-pink focus:outline-none"
                />
                {error && <p className="text-hot-pink text-[0.85rem]">{error}</p>}
                <button type="submit" className="btn-primary w-full">
                  Spin the Wheel
                </button>
                <p className="text-[0.72rem] text-ink-soft">
                  One spin per day. Discount codes are emailed to you and valid for 30 days.
                </p>
              </form>
            )}

            {phase === "spinning" && (
              <p className="text-ink-soft text-[0.95rem] py-4">Spinning… good luck!</p>
            )}

            {phase === "result" && result && (
              <div>
                {result.won ? (
                  <>
                    <p className="font-display text-[1.4rem] text-ink mb-1">You won {result.label}!</p>
                    <p className="text-ink-soft text-[0.85rem] mb-4">Your code is on its way to your inbox:</p>
                    {result.code && (
                      <button
                        onClick={copyCode}
                        className="w-full py-3.5 rounded-2xl bg-ink text-on-accent font-mono font-bold text-[1.05rem] tracking-widest hover:bg-ink/90 transition-colors"
                      >
                        {result.code} {copied ? "— copied!" : "(tap to copy)"}
                      </button>
                    )}
                    <p className="text-[0.75rem] text-ink-soft mt-3">
                      One use, valid for 30 days. Enter it at checkout on bookings or shop orders.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-display text-[1.4rem] text-ink mb-2">Better luck next time!</p>
                    <p className="text-ink-soft text-[0.9rem]">
                      You landed on {result.label} — but you&apos;re on the list now, so keep an eye on your inbox for offers.
                    </p>
                  </>
                )}
                <button onClick={() => setOpen(false)} className="btn-primary w-full mt-5">
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
