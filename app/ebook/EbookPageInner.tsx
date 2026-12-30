"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageSkeleton from "@/components/PageSkeleton";
import InlinePayment from "@/components/InlinePayment";
import { supabase } from "@/lib/supabase";
import { getAdSource, getGclid, getMetaCookies, trackPurchase, trackInitiateCheckout } from "@/lib/ad-tracking";

const PRICE = 19.99;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PERKS = [
  "Step-by-step slime recipes you can make in your own kitchen",
  "Full ingredients list with where to buy everything",
  "Pro tips and troubleshooting from studio sessions",
  "16-page PDF — yours forever, download instantly",
];

function EbookInner() {
  const searchParams = useSearchParams();
  const cancelled = searchParams.get("cancelled");
  const returnedIntent = searchParams.get("payment_intent");
  const redirectStatus = searchParams.get("redirect_status");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [paymentProvider, setPaymentProvider] = useState<"stripe" | "sumup">("stripe");
  const [step, setStep] = useState<"form" | "payment" | "done">("form");
  const [clientSecret, setClientSecret] = useState("");
  const [paymentIntentId, setPaymentIntentId] = useState("");
  const [publishableKey, setPublishableKey] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const handledReturn = useRef(false);

  useEffect(() => {
    supabase.from("site_settings").select("payment_provider").eq("id", 1).single().then(({ data }) => {
      if (data && data.payment_provider) {
        setPaymentProvider(data.payment_provider as "stripe" | "sumup");
      }
    });
  }, []);

  // Stripe 3DS redirect lands back here with ?payment_intent=…&redirect_status=…
  useEffect(() => {
    if (!returnedIntent || redirectStatus !== "succeeded" || handledReturn.current) return;
    handledReturn.current = true;
    fetch(`/api/ebook-confirm?payment_intent=${encodeURIComponent(returnedIntent)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setOrderNumber(d.orderNumber || "");
          setStep("done");
        }
      })
      .catch(() => {});
  }, [returnedIntent, redirectStatus]);

  async function confirmIntent(id: string) {
    const res = await fetch("/api/ebook-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentIntentId: id }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setOrderNumber(data.orderNumber || "");
      setStep("done");
    } else {
      // Payment succeeded but confirm raced the webhook — still show success,
      // the email is on its way either way.
      setStep("done");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Please enter your name");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError("Please enter a valid email address");
      return;
    }

    setLoading(true);
    try {
      if (paymentProvider === "sumup") {
        // SumUp has no embedded card form — hosted checkout redirect, same as
        // the rest of the site.
        const res = await fetch("/api/ebook-checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            paymentMethod: "sumup",
            adSource: getAdSource(),
            gclid: getGclid(),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.url) {
          setError(data.error || "Something went wrong — please try again");
          setLoading(false);
          return;
        }
        window.location.href = data.url;
        return;
      }

      // Stripe: embedded card form on this page
      const res = await fetch("/api/ebook-payment-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          adSource: getAdSource(),
          gclid: getGclid(),
          ...getMetaCookies(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.clientSecret) {
        setError(data.error || "Something went wrong — please try again");
        setLoading(false);
        return;
      }
      setClientSecret(data.clientSecret);
      setPaymentIntentId(data.paymentIntentId);
      trackInitiateCheckout(PRICE, "GBP", data.paymentIntentId);
      const modeRes = await fetch("/api/stripe-mode");
      const modeData = await modeRes.json();
      setPublishableKey(modeData.publishableKey || "");
      setStep("payment");
      setLoading(false);
    } catch {
      setError("Something went wrong — please try again");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-blue-light/20 via-card to-bright-lavender/20">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 py-12 sm:py-16">
        {cancelled && step === "form" && (
          <div className="mb-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 text-sm text-center">
            Checkout was cancelled — no payment was taken. Your eBook is still here whenever you're ready.
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-10 items-start">
          {/* Book mockup */}
          <div className="flex flex-col items-center">
            <div className="relative w-64 sm:w-72 aspect-[3/4] rounded-2xl shadow-2xl overflow-hidden bg-gradient-to-br from-bright-lavender via-sky-blue-light to-bright-lavender">
              <img
                src="/images/slime_mixing.jpg.jpeg"
                alt="Slime being mixed at The Slime Studio"
                className="absolute inset-0 w-full h-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#2b2350]/90 via-[#2b2350]/40 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-center">
                <p className="text-white/80 text-[0.7rem] uppercase tracking-[0.2em] mb-2">The Slime Studio</p>
                <h1 className="font-display text-white text-2xl sm:text-3xl leading-tight">
                  The Slime Studio<br />at Home Guide
                </h1>
                <p className="text-white/80 text-sm mt-2">Make amazing slime in your own kitchen</p>
              </div>
            </div>
            <p className="mt-4 text-ink-soft text-sm">16-page PDF · Instant email delivery</p>
          </div>

          {/* Sales + checkout */}
          <div>
            {step === "done" ? (
              <div className="bg-white rounded-3xl p-8 shadow-xl shadow-ink/10 ring-1 ring-ink/[0.06] text-center">
                <div className="w-16 h-16 rounded-full bg-aquamarine/30 flex items-center justify-center mx-auto mb-6">
                  <span className="text-3xl">✓</span>
                </div>
                <h2 className="font-display text-2xl text-ink mb-3">You're all set!</h2>
                <p className="text-ink-soft mb-2">
                  Thanks for buying The Slime Studio at Home Guide{orderNumber ? ` (${orderNumber})` : ""}.
                </p>
                <p className="text-ink-soft mb-6">
                  Your download link is on its way to <strong className="text-ink">{email}</strong> — it should arrive within a minute.
                </p>
                <Link
                  href="/"
                  className="inline-block rounded-full bg-sky-blue-light text-ink font-semibold px-8 py-3 hover:opacity-90 transition-opacity"
                >
                  Back to the studio
                </Link>
              </div>
            ) : step === "payment" ? (
              <div className="bg-white rounded-3xl p-5 md:p-8 shadow-xl shadow-ink/10 ring-1 ring-ink/[0.06]">
                <h2 className="font-display text-lg md:text-xl mb-2 text-center">Complete Your Payment</h2>
                <p className="text-sm text-ink-soft text-center mb-1">
                  <strong className="text-ink">The Slime Studio at Home Guide</strong> (PDF eBook) · <strong className="text-ink">£{PRICE.toFixed(2)}</strong>
                </p>
                <p className="text-[0.8rem] text-ink-soft text-center mb-5">
                  Download link will be emailed to <strong className="text-ink">{email}</strong>
                </p>
                <InlinePayment
                  clientSecret={clientSecret}
                  publishableKey={publishableKey}
                  amount={PRICE}
                  email={email}
                  onSuccess={() => {
                    trackPurchase(PRICE, "GBP", paymentIntentId, email);
                    confirmIntent(paymentIntentId);
                  }}
                  onCancel={() => setStep("form")}
                />
              </div>
            ) : (
              <>
                <p className="text-[0.8rem] uppercase tracking-[0.15em] text-ink-soft mb-2">Digital eBook</p>
                <h2 className="font-display text-3xl sm:text-4xl text-ink mb-3">Make Slime at Home</h2>
                <p className="text-ink-soft leading-relaxed mb-6">
                  Take the magic of the studio home with you. Our step-by-step guide walks you through
                  everything you need to create amazing slime in your own kitchen — no studio visit required.
                </p>

                <ul className="space-y-3 mb-8">
                  {PERKS.map((perk) => (
                    <li key={perk} className="flex items-start gap-3 text-ink">
                      <span className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full bg-bright-lavender/40 flex items-center justify-center text-[0.7rem]">✓</span>
                      <span className="text-[0.95rem]">{perk}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex items-baseline gap-3 mb-6">
                  <span className="font-display text-4xl text-ink">£{PRICE.toFixed(2)}</span>
                  <span className="text-ink-soft text-sm">one-time payment · instant download</span>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="ebook-name" className="block text-sm font-medium text-ink mb-1">Your name</label>
                    <input
                      id="ebook-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Jane Smith"
                      className="w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-ink focus:outline-none focus:ring-2 focus:ring-bright-lavender"
                      autoComplete="name"
                    />
                  </div>
                  <div>
                    <label htmlFor="ebook-email" className="block text-sm font-medium text-ink mb-1">Email address</label>
                    <input
                      id="ebook-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-ink focus:outline-none focus:ring-2 focus:ring-bright-lavender"
                      autoComplete="email"
                      required
                    />
                    <p className="mt-1 text-xs text-ink-soft">Your download link is sent here instantly after payment.</p>
                  </div>

                  {error && <p className="text-sm text-red-600">{error}</p>}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-full bg-gradient-to-r from-amber-400 via-hot-pink to-fuchsia-500 text-white font-bold py-4 text-lg shadow-lg shadow-hot-pink/30 hover:shadow-xl hover:-translate-y-0.5 transition-all disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    {loading ? "Loading payment form…" : `Buy Now — £${PRICE.toFixed(2)}`}
                  </button>
                  <p className="text-center text-xs text-ink-soft">
                    Secure payment · Card, Apple Pay & Google Pay accepted
                  </p>
                </form>

                <p className="mt-6 text-sm text-ink-soft">
                  Rather make it in person?{" "}
                  <Link href="/booking" className="text-hot-pink font-medium hover:underline">
                    Book a slime making session →
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function EbookPageInner() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EbookInner />
    </Suspense>
  );
}
