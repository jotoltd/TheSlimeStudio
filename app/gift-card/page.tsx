"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { getAdSource, getGclid } from "@/lib/ad-tracking";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const PRESET_AMOUNTS = [10, 15, 25, 50, 75, 100];
const MAX_CARDS = 10;
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 500;

type CartCard = {
  amount: number;
  recipientName?: string;
  recipientEmail?: string;
  message?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GiftCardInner() {
  const searchParams = useSearchParams();
  const cancelled = searchParams.get("cancelled");

  // Draft card being built
  const [amount, setAmount] = useState(50);
  const [customAmount, setCustomAmount] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [message, setMessage] = useState("");

  const [cart, setCart] = useState<CartCard[]>([]);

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
  }, []);

  function handlePresetClick(value: number) {
    setAmount(value);
    setCustomAmount("");
  }

  function handleCustomAmountChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value;
    setCustomAmount(value);
    const num = parseFloat(value);
    if (!isNaN(num) && num > 0) {
      setAmount(num);
    }
  }

  function addToCart() {
    setError("");
    if (amount < MIN_AMOUNT) {
      setError(`Gift card amount must be at least £${MIN_AMOUNT}`);
      return;
    }
    if (amount > MAX_AMOUNT) {
      setError(`Gift card amount cannot exceed £${MAX_AMOUNT}`);
      return;
    }
    if (cart.length >= MAX_CARDS) {
      setError(`You can add at most ${MAX_CARDS} gift cards per order`);
      return;
    }
    if (recipientEmail && !EMAIL_RE.test(recipientEmail)) {
      setError("Please enter a valid recipient email address");
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        amount,
        recipientName: recipientName.trim() || undefined,
        recipientEmail: recipientEmail.trim() || undefined,
        message: message.trim() || undefined,
      },
    ]);
    // Reset the draft for the next card
    setAmount(50);
    setCustomAmount("");
    setRecipientName("");
    setRecipientEmail("");
    setMessage("");
  }

  function removeFromCart(index: number) {
    setCart((prev) => prev.filter((_, i) => i !== index));
  }

  const cartTotal = cart.reduce((sum, c) => sum + c.amount, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (cart.length === 0) {
      setError("Add at least one gift card to your order");
      return;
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

    try {
      const res = await fetch("/api/gift-card-purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cards: cart,
          purchaserName: purchaserName.trim(),
          purchaserEmail: purchaserEmail.trim(),
          paymentMethod: paymentProvider,
          customerId,
          adSource: getAdSource(),
          gclid: getGclid(),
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
            </svg>
          </div>
          <h1 className="font-display text-4xl text-ink mb-3">Gift Cards</h1>
          <p className="text-ink-soft text-lg">
            Give the gift of slime! Perfect for birthdays, holidays, or just because.
          </p>
          <p className="text-ink-soft text-sm mt-2">
            Buying for a crowd? Add multiple cards below and pay once.
          </p>
        </div>

        {cancelled && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm text-center">
            Checkout was cancelled. Please try again.
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-lg p-6 md:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Card builder */}
            <div>
              <h3 className="font-semibold text-ink mb-3">1. Add a gift card</h3>
              <div>
                <label className="block text-sm font-semibold text-ink mb-3">Amount</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">
                  {PRESET_AMOUNTS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => handlePresetClick(value)}
                      className={`py-3 rounded-xl text-sm font-medium transition-all ${
                        amount === value && !customAmount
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
                    value={customAmount}
                    onChange={handleCustomAmountChange}
                    placeholder="Custom amount (min £10, max £500)"
                    min="10"
                    max="500"
                    step="0.01"
                    className="w-full pl-8 pr-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                  />
                </div>
                {amount < MIN_AMOUNT && (
                  <p className="text-red-600 text-xs mt-1">Minimum amount is £{MIN_AMOUNT}</p>
                )}
                {amount > MAX_AMOUNT && (
                  <p className="text-red-600 text-xs mt-1">Maximum amount is £{MAX_AMOUNT}</p>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-medium text-ink mb-1.5">Recipient Name <span className="text-ink-soft font-normal">(optional)</span></label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Jane Doe"
                    className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink mb-1.5">Recipient Email <span className="text-ink-soft font-normal">(optional)</span></label>
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="jane@example.com"
                    className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                  />
                </div>
              </div>
              <div className="mt-4">
                <label className="block text-sm font-medium text-ink mb-1.5">Personal Message <span className="text-ink-soft font-normal">(optional)</span></label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Happy Birthday! Hope you have a slime-tastic day!"
                  rows={2}
                  maxLength={200}
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light resize-none"
                />
                <p className="text-xs text-ink-soft mt-1">{message.length}/200 characters</p>
              </div>

              <button
                type="button"
                onClick={addToCart}
                disabled={amount < MIN_AMOUNT || amount > MAX_AMOUNT || cart.length >= MAX_CARDS}
                className="mt-4 px-5 py-2.5 rounded-xl bg-ink/5 text-ink font-semibold text-sm hover:bg-ink/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                + Add £{amount.toFixed(2)} card to order
              </button>
              <p className="text-ink-soft text-xs mt-3">
                {expiryText}
              </p>
            </div>

            {/* Cart */}
            {cart.length > 0 && (
              <div>
                <h3 className="font-semibold text-ink mb-3">2. Your order ({cart.length} card{cart.length !== 1 ? "s" : ""})</h3>
                <div className="space-y-2">
                  {cart.map((card, i) => (
                    <div key={i} className="flex items-center justify-between bg-ink/5 rounded-xl px-4 py-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-ink">£{card.amount.toFixed(2)} gift card</div>
                        <div className="text-xs text-ink-soft truncate">
                          {card.recipientName || card.recipientEmail
                            ? `For ${card.recipientName || card.recipientEmail}`
                            : "For yourself"}
                          {card.message ? ` — “${card.message.length > 40 ? card.message.slice(0, 40) + "…" : card.message}”` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(i)}
                        className="ml-3 text-ink-soft hover:text-red-600 text-sm font-medium shrink-0"
                        aria-label="Remove card"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {shopLive && (
              <div className="text-center mt-6">
                <Link href="/shop" className="btn-primary inline-block">Continue Shopping</Link>
              </div>
            )}

            <div className="text-center mt-4">
              <Link href="/gift-card/balance" className="text-sky-blue-light hover:underline text-sm">
                Check Gift Card Balance
              </Link>
            </div>

            {/* Purchaser Details */}
            <div className="space-y-4">
              <h3 className="font-semibold text-ink">{cart.length > 0 ? "3." : "2."} Your Details</h3>
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Your Name *</label>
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
                <label className="block text-sm font-medium text-ink mb-1.5">Your Email *</label>
                <input
                  type="email"
                  value={purchaserEmail}
                  onChange={(e) => setPurchaserEmail(e.target.value)}
                  placeholder="john@example.com"
                  required
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
                <p className="text-xs text-ink-soft mt-1">You&apos;ll get a copy of every gift card at this address.</p>
              </div>
            </div>

            {/* Summary */}
            <div className="bg-ink/5 rounded-xl p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-ink-soft">Gift Cards ({cart.length})</span>
                <span className="font-semibold text-ink">£{cartTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-soft">Processing Fee</span>
                <span className="font-semibold text-ink">Free</span>
              </div>
              <div className="border-t border-ink/10 pt-2 flex justify-between">
                <span className="font-semibold text-ink">Total</span>
                <span className="font-display font-bold text-ink text-lg">£{cartTotal.toFixed(2)}</span>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || cart.length === 0}
              className="w-full py-3.5 rounded-xl bg-sky-blue-light text-ink font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Creating Checkout..." : cart.length > 1 ? `Pay £${cartTotal.toFixed(2)} for ${cart.length} cards` : `Pay £${cartTotal.toFixed(2)}`}
            </button>

            <p className="text-xs text-ink-soft text-center">
              {expiryText} Cannot be refunded or exchanged for cash.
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
    <Suspense fallback={<div className="min-h-[50vh] grid place-items-center text-ink-soft">Loading...</div>}>
      <GiftCardInner />
    </Suspense>
  );
}
