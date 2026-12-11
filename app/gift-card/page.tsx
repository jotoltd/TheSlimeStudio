"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { getAdSource, getGclid, getMetaCookies, trackViewContent, trackInitiateCheckout } from "@/lib/ad-tracking";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageSkeleton from "@/components/PageSkeleton";

const PRESET_AMOUNTS = [10, 15, 25, 50, 75, 100];
const MAX_CARDS = 10;
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 500;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type DraftCard = {
  amount: number;
  custom: string;
  recipientName: string;
  recipientEmail: string;
  message: string;
  giftOpen: boolean;
};

const emptyCard = (): DraftCard => ({ amount: 50, custom: "", recipientName: "", recipientEmail: "", message: "", giftOpen: false });

function GiftCardInner() {
  const searchParams = useSearchParams();
  const cancelled = searchParams.get("cancelled");

  const [cards, setCards] = useState<DraftCard[]>([emptyCard()]);
  const [purchaserName, setPurchaserName] = useState("");
  const [purchaserEmail, setPurchaserEmail] = useState("");
  const [paymentProvider, setPaymentProvider] = useState<"stripe" | "sumup">("stripe");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [expiryText, setExpiryText] = useState("Gift cards are valid for 3 months from the date of purchase.");
  const [shopLive, setShopLive] = useState(false);

  useEffect(() => {
    supabase.from("site_settings").select("payment_provider").eq("id", 1).single().then(({ data }) => {
      if (data && data.payment_provider) {
        setPaymentProvider(data.payment_provider as "stripe" | "sumup");
      }
    });
    supabase.from("shop_settings").select("live").eq("id", 1).maybeSingle().then(({ data }) => {
      setShopLive(!!data?.live);
    });
    // Must mirror resolveGiftCardExpiry() server-side: "none" = never,
    // a future date = valid until, anything else = 3-month fallback.
    supabase.from("site_content").select("value").eq("key", "gift_card_expiry_date").maybeSingle().then(({ data }) => {
      const v = data?.value?.trim();
      if (v === "none") {
        setExpiryText("Gift cards never expire.");
      } else if (v) {
        const d = new Date(v);
        if (!isNaN(d.getTime()) && d > new Date()) {
          setExpiryText(`Gift cards are valid until ${d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.`);
        }
      }
    });
    fetch("/api/account/me").then(r => r.json()).then(data => {
      if (data.authenticated && data.customerId) {
        setCustomerId(data.customerId);
      }
    }).catch(() => {});
    // Funnel signal for Meta — ViewContent on page view so the Sales campaign
    // can see the top of the funnel, not just Purchases.
    trackViewContent("Gift Card");
  }, []);

  function updateCard(index: number, patch: Partial<DraftCard>) {
    setCards((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  function setPreset(index: number, value: number) {
    updateCard(index, { amount: value, custom: "" });
  }

  function setCustom(index: number, value: string) {
    const num = parseFloat(value);
    updateCard(index, { custom: value, amount: !isNaN(num) && num > 0 ? num : 0 });
  }

  function addCard() {
    if (cards.length >= MAX_CARDS) return;
    setCards((prev) => [...prev, emptyCard()]);
  }

  function removeCard(index: number) {
    setCards((prev) => prev.filter((_, i) => i !== index));
  }

  const total = cards.reduce((sum, c) => sum + (c.amount || 0), 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (!c.amount || c.amount < MIN_AMOUNT) {
        setError(`Card ${i + 1}: amount must be at least £${MIN_AMOUNT}`);
        return;
      }
      if (c.amount > MAX_AMOUNT) {
        setError(`Card ${i + 1}: amount cannot exceed £${MAX_AMOUNT}`);
        return;
      }
      if (c.recipientEmail && !EMAIL_RE.test(c.recipientEmail)) {
        setError(`Card ${i + 1}: please enter a valid recipient email`);
        return;
      }
    }
    if (!purchaserName.trim() || !purchaserEmail.trim()) {
      setError("Please enter your name and email");
      return;
    }
    if (!EMAIL_RE.test(purchaserEmail)) {
      setError("Please enter a valid email address");
      return;
    }

    setLoading(true);
    trackInitiateCheckout(total, "GBP");

    try {
      const res = await fetch("/api/gift-card-purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cards: cards.map((c) => ({
            amount: c.amount,
            recipientName: c.recipientName.trim() || undefined,
            recipientEmail: c.recipientEmail.trim() || undefined,
            message: c.message.trim() || undefined,
          })),
          purchaserName: purchaserName.trim(),
          purchaserEmail: purchaserEmail.trim(),
          paymentMethod: paymentProvider,
          customerId,
          adSource: getAdSource(),
          gclid: getGclid(),
          ...(() => { const { fbp, fbc } = getMetaCookies(); return { fbp, fbc }; })(),
        }),
      });

      const data = await res.json();
      if (data.error) {
        setError(data.error);
        setLoading(false);
      } else if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      setError("Failed to create checkout. Please try again.");
      setLoading(false);
    }
  }

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-gradient-to-br from-sky-blue-light/20 via-card to-bright-lavender/20 py-12 px-4">
        <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          {/* Gift Card Illustration */}
          <div className="flex justify-center mb-6">
            <svg width="220" height="160" viewBox="0 0 220 160" fill="none" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="cardBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#abf7dc" />
                  <stop offset="100%" stopColor="#64d8ec" />
                </linearGradient>
                <linearGradient id="bowLoop" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ff6fae" />
                  <stop offset="100%" stopColor="#ff2d78" />
                </linearGradient>
                <linearGradient id="bowLoop2" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ff2d78" />
                  <stop offset="100%" stopColor="#CBC3E3" />
                </linearGradient>
                <filter id="cardShadow" x="-10%" y="-10%" width="120%" height="130%">
                  <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#211B3D" floodOpacity="0.15" />
                </filter>
              </defs>

              {/* Gift card body */}
              <g filter="url(#cardShadow)">
                <rect x="20" y="45" width="180" height="100" rx="12" fill="url(#cardBg)" />
                <rect x="20" y="45" width="180" height="100" rx="12" fill="none" stroke="#fff" strokeWidth="2" opacity="0.5" />

                {/* Slime logo on card */}
                <image href="/images/header_logo.png" x="35" y="55" width="90" height="28" opacity="0.9" />

                {/* Gift card chip */}
                <rect x="40" y="108" width="30" height="22" rx="4" fill="#211B3D" opacity="0.12" />
                <rect x="43" y="111" width="24" height="16" rx="2" fill="#211B3D" opacity="0.08" />

                {/* Dots pattern on right side */}
                <circle cx="155" cy="115" r="3" fill="#fff" opacity="0.4" />
                <circle cx="168" cy="115" r="3" fill="#fff" opacity="0.4" />
                <circle cx="181" cy="115" r="3" fill="#fff" opacity="0.4" />
                <circle cx="155" cy="128" r="3" fill="#fff" opacity="0.3" />
                <circle cx="168" cy="128" r="3" fill="#fff" opacity="0.3" />
                <circle cx="181" cy="128" r="3" fill="#fff" opacity="0.3" />
              </g>

              {/* Bow on top of card */}
              {/* Left loop */}
              <path d="M110 50 C90 20, 60 15, 55 35 C52 48, 75 52, 110 50 Z" fill="url(#bowLoop)" />
              {/* Right loop */}
              <path d="M110 50 C130 20, 160 15, 165 35 C168 48, 145 52, 110 50 Z" fill="url(#bowLoop2)" />
              {/* Ribbon tails */}
              <path d="M105 50 L92 90 L100 88 L108 55 Z" fill="#ff2d78" opacity="0.85" />
              <path d="M115 50 L128 90 L120 88 L112 55 Z" fill="#ff6fae" opacity="0.85" />
              {/* Bow knot center */}
              <ellipse cx="110" cy="50" rx="10" ry="8" fill="#ff2d78" />
              <ellipse cx="110" cy="48" rx="7" ry="5" fill="#ff6fae" opacity="0.6" />
              {/* Highlight on bow */}
              <ellipse cx="100" cy="38" rx="8" ry="4" fill="#fff" opacity="0.3" transform="rotate(-20 100 38)" />
              <ellipse cx="120" cy="38" rx="8" ry="4" fill="#fff" opacity="0.3" transform="rotate(20 120 38)" />

              {/* Santa hat perched on the card's top-right corner */}
              <g transform="rotate(14 168 40)">
                {/* hat cone */}
                <path d="M150 36 C158 12, 196 8, 206 30 C192 27, 162 30, 150 36 Z" fill="#dc2626" />
                <path d="M150 36 C158 12, 196 8, 206 30 C192 27, 162 30, 150 36 Z" fill="none" stroke="#991b1b" strokeWidth="1.5" opacity="0.5" />
                {/* white brim */}
                <rect x="144" y="32" width="68" height="13" rx="6.5" fill="#fff" />
                {/* pompom */}
                <circle cx="208" cy="27" r="8.5" fill="#fff" />
                <circle cx="205.5" cy="24.5" r="3" fill="#e2e8f0" />
                {/* holly sprig on the brim */}
                <path d="M186 44 q4 -8 10 -9" stroke="#166534" strokeWidth="2" fill="none" strokeLinecap="round" />
                <circle cx="184" cy="45" r="3" fill="#dc2626" />
                <circle cx="190" cy="42" r="2.6" fill="#b91c1c" />
                <ellipse cx="190" cy="38" rx="4" ry="2.4" fill="#16a34a" transform="rotate(-30 190 38)" />
              </g>
            </svg>
          </div>
          <h1 className="font-display text-4xl text-ink mb-3">Gift Cards</h1>
          <p className="text-ink-soft text-lg">
            Give the gift of slime! Perfect for birthdays, holidays, or just because.
          </p>
          <p className="text-ink-soft text-sm mt-2">
            Buying for a few people? Add another card below — pay once.
          </p>
        </div>

        {cancelled && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm text-center">
            Checkout was cancelled. Please try again.
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-lg p-6 md:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Cards */}
            {cards.map((card, i) => (
              <div
                key={i}
                className={`rounded-2xl border-2 p-5 ${
                  i === 0 ? "border-sky-blue-light/40 bg-sky-blue-light/5" : "border-ink/10 bg-ink/[0.02]"
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-ink">
                    {cards.length > 1 ? `Card ${i + 1}` : "Your gift card"}
                    <span className="ml-2 text-sm font-normal text-ink-soft">£{(card.amount || 0).toFixed(2)}</span>
                  </h3>
                  {i > 0 && (
                    <button
                      type="button"
                      onClick={() => removeCard(i)}
                      className="text-ink-soft hover:text-red-600 text-sm font-medium"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">
                  {PRESET_AMOUNTS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPreset(i, value)}
                      className={`py-3 rounded-xl text-sm font-medium transition-all ${
                        card.amount === value && !card.custom
                          ? "bg-sky-blue-light text-ink ring-2 ring-sky-blue-light"
                          : "bg-ink/5 text-ink hover:bg-ink/10"
                      }`}
                    >
                      £{value}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft font-medium text-sm">£</span>
                  <input
                    type="number"
                    value={card.custom}
                    onChange={(e) => setCustom(i, e.target.value)}
                    placeholder="Custom amount (min £10, max £500)"
                    min="10"
                    max="500"
                    step="0.01"
                    className="w-full pl-8 pr-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light bg-white"
                  />
                </div>
                {(card.amount < MIN_AMOUNT || card.amount > MAX_AMOUNT) && card.custom !== "" && (
                  <p className="text-red-600 text-xs mt-1">
                    {card.amount < MIN_AMOUNT ? `Minimum amount is £${MIN_AMOUNT}` : `Maximum amount is £${MAX_AMOUNT}`}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => updateCard(i, { giftOpen: !card.giftOpen })}
                  className="mt-4 flex items-center gap-1.5 text-sm font-medium text-sky-blue-light hover:underline"
                >
                  <span className={`transition-transform inline-block ${card.giftOpen ? "rotate-90" : ""}`}>▸</span>
                  {card.giftOpen ? "Hide gift details" : "Sending as a gift? Add recipient & message"}
                </button>

                {card.giftOpen && (
                  <div className="mt-4 space-y-4 rounded-xl bg-white border border-ink/10 p-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-ink mb-1.5">Recipient name</label>
                        <input
                          type="text"
                          value={card.recipientName}
                          onChange={(e) => updateCard(i, { recipientName: e.target.value })}
                          placeholder="Jane Doe"
                          className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-ink mb-1.5">Recipient email</label>
                        <input
                          type="email"
                          value={card.recipientEmail}
                          onChange={(e) => updateCard(i, { recipientEmail: e.target.value })}
                          placeholder="jane@example.com"
                          className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-ink mb-1.5">Message</label>
                      <textarea
                        value={card.message}
                        onChange={(e) => updateCard(i, { message: e.target.value })}
                        placeholder="Happy Birthday! Hope you have a slime-tastic day!"
                        rows={2}
                        maxLength={200}
                        className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light resize-none"
                      />
                      <p className="text-xs text-ink-soft mt-1">{card.message.length}/200</p>
                    </div>
                    <p className="text-xs text-ink-soft">
                      The recipient gets their own email with the code — you get a copy too.
                    </p>
                  </div>
                )}
              </div>
            ))}

            {cards.length < MAX_CARDS && (
              <button
                type="button"
                onClick={addCard}
                className="w-full py-3 rounded-2xl border-2 border-dashed border-ink/20 text-ink-soft font-semibold text-sm hover:border-sky-blue-light hover:text-ink transition-colors"
              >
                + Add another card
              </button>
            )}
            {cards.length >= MAX_CARDS && (
              <p className="text-xs text-ink-soft text-center">Maximum of {MAX_CARDS} cards per order</p>
            )}

            <p className="text-ink-soft text-xs">
              {expiryText} Each card gets its own code and is emailed to its recipient — you get a copy of every card at your email below.
            </p>

            {shopLive && (
              <div className="text-center">
                <Link href="/shop" className="btn-primary inline-block">Continue Shopping</Link>
              </div>
            )}

            <div className="text-center">
              <Link href="/gift-card/balance" className="text-sky-blue-light hover:underline text-sm">
                Check Gift Card Balance
              </Link>
            </div>

            {/* Purchaser Details */}
            <div className="space-y-4 rounded-2xl border-2 border-ink/10 p-5">
              <h3 className="font-semibold text-ink">Your details</h3>
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Your name *</label>
                <input
                  type="text"
                  value={purchaserName}
                  onChange={(e) => setPurchaserName(e.target.value)}
                  placeholder="John Smith"
                  required
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Your email *</label>
                <input
                  type="email"
                  value={purchaserEmail}
                  onChange={(e) => setPurchaserEmail(e.target.value)}
                  placeholder="john@example.com"
                  required
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
                <p className="text-xs text-ink-soft mt-1">Your receipt and a copy of every gift card code go here.</p>
              </div>
            </div>

            {/* Summary */}
            <div className="bg-ink/5 rounded-xl p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-ink-soft">
                  {cards.length} gift card{cards.length !== 1 ? "s" : ""}
                </span>
                <span className="font-semibold text-ink">£{total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-soft">Processing fee</span>
                <span className="font-semibold text-ink">Free</span>
              </div>
              <div className="border-t border-ink/10 pt-2 flex justify-between">
                <span className="font-semibold text-ink">Total</span>
                <span className="font-display font-bold text-ink text-lg">£{total.toFixed(2)}</span>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || cards.some((c) => !c.amount || c.amount < MIN_AMOUNT || c.amount > MAX_AMOUNT)}
              className="w-full py-3.5 rounded-xl bg-sky-blue-light text-ink font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Creating checkout..." : cards.length > 1 ? `Pay £${total.toFixed(2)} for ${cards.length} cards` : `Pay £${total.toFixed(2)}`}
            </button>

            <p className="text-xs text-ink-soft text-center">
              Cannot be refunded or exchanged for cash.
            </p>
          </form>
        </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default function GiftCardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GiftCardInner />
    </Suspense>
  );
}
