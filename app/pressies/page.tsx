"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const SESSION_KEY = "spinSessionToken";
const UNWRAP_MS = 1400;

const PRESENT_COLORS = ["#d64545", "#2e8b57", "#d4a017", "#4a7fc1", "#8e44ad", "#e67e22", "#c2185b", "#00838f"];

// Deterministic-ish scatter so the pile looks handmade but stable per load.
const PILE = Array.from({ length: 14 }, (_, i) => ({
  x: (i * 37 + 11) % 78,          // % left
  y: (i * 53 + 7) % 62,           // % top
  r: ((i * 29) % 24) - 12,        // rotation deg
  s: 0.85 + ((i * 13) % 30) / 100, // scale
  c: PRESENT_COLORS[i % PRESENT_COLORS.length],
}));

function getSessionToken(): string {
  try {
    let t = localStorage.getItem(SESSION_KEY);
    if (!t) {
      t = crypto.randomUUID();
      localStorage.setItem(SESSION_KEY, t);
    }
    return t;
  } catch {
    return "";
  }
}

type Result = { won: boolean; label: string };
type ClaimedCode = { label: string; code: string };

export default function PressiesPage() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [unwrappedToday, setUnwrappedToday] = useState(false);
  const [played, setPlayed] = useState(0);
  const [pendingClaims, setPendingClaims] = useState(0);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [sessionToken, setSessionToken] = useState("");

  const [unwrapping, setUnwrapping] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [claimedCodes, setClaimedCodes] = useState<ClaimedCode[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const token = getSessionToken();
    setSessionToken(token);
    if (!token) { setEnabled(true); return; }
    fetch(`/api/present?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => {
        setUnwrappedToday(!!d.unwrappedToday);
        setPlayed(d.played || 0);
        setPendingClaims(d.pending || 0);
      })
      .catch(() => {});
    fetch("/api/account/me")
      .then((r) => r.json())
      .then((d) => setAuthed(!!d.authenticated))
      .catch(() => setAuthed(false));
    setEnabled(true);
  }, []);

  const pile = PILE;

  async function unwrap(index: number) {
    if (unwrapping !== null || result || unwrappedToday || !sessionToken) return;
    setError("");
    setUnwrapping(index);
    try {
      const res = await fetch("/api/present", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong — try again.");
        setUnwrapping(null);
        if (res.status === 429) setUnwrappedToday(true);
        return;
      }
      setUnwrappedToday(true);
      setPlayed((p) => p + 1);
      if (data.won) setPendingClaims((p) => p + 1);
      setTimeout(() => {
        setResult({ won: !!data.won, label: data.label });
        setUnwrapping(null);
      }, UNWRAP_MS);
    } catch {
      setError("Something went wrong — try again.");
      setUnwrapping(null);
    }
  }

  async function handleClaim() {
    setClaiming(true); setError(""); setNeedsLogin(false);
    try {
      const res = await fetch("/api/spin/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionToken }),
      });
      const data = await res.json();
      if (res.status === 401 || data.loginRequired) {
        setNeedsLogin(true);
        setAuthed(false);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Couldn't claim your prize — please try again.");
        return;
      }
      setClaimedCodes(data.codes || []);
      setPendingClaims(0);
    } catch {
      setError("Couldn't claim your prize — please try again.");
    } finally {
      setClaiming(false);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {}
  }

  const canPlay = enabled && !unwrappedToday && !result && unwrapping === null;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 container py-10 md:py-16">
        <div className="max-w-2xl mx-auto text-center">
          <p className="text-[0.8rem] font-semibold tracking-[0.2em] uppercase text-hot-pink mb-2">
            Christmas Promo
          </p>
          <h1 className="font-display text-[2rem] md:text-[2.8rem] text-ink mb-3">
            Unwrap a Pressie! 🎄
          </h1>
          <p className="text-ink-soft text-[0.95rem] md:text-[1.05rem] mb-8 max-w-lg mx-auto">
            Pick a present and unwrap it — you might win a discount on slime sessions,
            parties or shop orders. One unwrap per day.
          </p>

          {pendingClaims > 0 && claimedCodes.length === 0 && (
            <button
              onClick={handleClaim}
              disabled={claiming}
              className="mb-6 px-6 py-3 rounded-full bg-hot-pink text-on-accent font-display font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              {claiming ? "Claiming…" : `🎁 Claim ${pendingClaims} unclaimed prize${pendingClaims > 1 ? "s" : ""}`}
            </button>
          )}

          {/* Present pile */}
          <div className="relative h-[340px] md:h-[400px] rounded-[28px] bg-gradient-to-b from-emerald-50 to-red-50 border-4 border-dashed border-red-200/70 mb-6 overflow-hidden">
            {/* snow dusting */}
            <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-white/80 to-transparent" />
            {pile.map((p, i) => {
              const isUnwrapping = unwrapping === i;
              const opened = result !== null || unwrappedToday;
              return (
                <button
                  key={i}
                  onClick={() => unwrap(i)}
                  disabled={!canPlay}
                  aria-label={`Present ${i + 1}`}
                  className={`absolute grid place-items-center w-14 h-14 md:w-16 md:h-16 rounded-2xl shadow-lg transition-all duration-300 ${
                    canPlay ? "hover:scale-110 hover:-translate-y-1 cursor-pointer" : "cursor-default"
                  } ${isUnwrapping ? "animate-bounce" : ""} ${opened && !isUnwrapping ? "opacity-40 saturate-50" : ""}`}
                  style={{
                    left: `${p.x}%`,
                    top: `${p.y}%`,
                    transform: `rotate(${p.r}deg) scale(${p.s})`,
                    background: `linear-gradient(180deg, ${p.c} 0%, ${p.c}cc 30%, ${p.c} 100%)`,
                  }}
                >
                  <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] bg-white/85 rounded" />
                  <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] bg-white/85 rounded" />
                  <span className="absolute -top-2.5 text-lg leading-none" aria-hidden="true">🎀</span>
                  {isUnwrapping && <span className="text-xl animate-spin" aria-hidden="true">✨</span>}
                </button>
              );
            })}
            {unwrappedToday && !result && (
              <p className="absolute inset-x-0 bottom-4 text-[0.9rem] font-medium text-ink-soft">
                You&apos;ve unwrapped today&apos;s pressie — come back tomorrow!
              </p>
            )}
          </div>

          {error && <p className="text-hot-pink text-[0.9rem] mb-4">{error}</p>}

          {/* Result */}
          {result && claimedCodes.length === 0 && (
            <div className="bg-white rounded-[24px] shadow-xl border border-ink/10 p-6 md:p-8">
              {result.won ? (
                <>
                  <p className="font-display text-[1.6rem] text-ink mb-1">You won {result.label}! 🎉</p>
                  <p className="text-ink-soft text-[0.9rem] mb-5">
                    {authed ? "Claim your prize below." : "Sign in or register to claim your prize."}
                  </p>
                  {needsLogin || authed === false ? (
                    <Link href="/account/login" className="btn-primary inline-block">
                      Sign In or Register
                    </Link>
                  ) : (
                    <button onClick={handleClaim} disabled={claiming} className="btn-primary">
                      {claiming ? "Claiming…" : "Claim Prize"}
                    </button>
                  )}
                  {needsLogin && (
                    <p className="text-[0.8rem] text-ink-soft mt-2">
                      Sign in and come back to this page — your prize will be waiting.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="font-display text-[1.4rem] text-ink mb-1">Better luck next time!</p>
                  <p className="text-ink-soft text-[0.9rem] mb-1">This one was {result.label}.</p>
                  <p className="text-[0.8rem] text-ink-soft">
                    That&apos;s your pressie for today — come back tomorrow for another chance.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Claimed codes */}
          {claimedCodes.length > 0 && (
            <div className="bg-white rounded-[24px] shadow-xl border border-ink/10 p-6 md:p-8">
              <p className="font-display text-[1.4rem] text-ink mb-1">
                {claimedCodes.length === 1 ? "Prize claimed!" : `${claimedCodes.length} prizes claimed!`}
              </p>
              <p className="text-ink-soft text-[0.85rem] mb-4">
                Codes sent to your email — single-use, valid 30 days:
              </p>
              <div className="space-y-2">
                {claimedCodes.map((c) => (
                  <button
                    key={c.code}
                    onClick={() => copyCode(c.code)}
                    className="w-full py-3 rounded-2xl bg-ink text-on-accent font-mono font-bold text-[0.95rem] tracking-widest hover:bg-ink/90 transition-colors"
                  >
                    {c.code} <span className="font-sans font-normal text-[0.75rem] opacity-70">({c.label})</span>
                    {copiedCode === c.code ? " — copied!" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-[0.78rem] text-ink-soft mt-6">
            {played > 0 ? `${played} pressie${played === 1 ? "" : "s"} unwrapped — ` : ""}
            Prizes are real discount codes for bookings and shop orders.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
