"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageSkeleton from "@/components/PageSkeleton";
import InlinePayment from "@/components/InlinePayment";
import PaymentBadges from "@/components/PaymentBadges";
import Testimonials from "@/components/Testimonials";
import { supabase } from "@/lib/supabase";
import { getAdSource, getGclid, getMetaCookies, trackPurchase, trackInitiateCheckout } from "@/lib/ad-tracking";

const PRICE = 19.99;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PERKS = [
  { icon: "🧪", title: "Recipes that actually work", desc: "Tested slime recipes from the studio — fluffy, clear, butter, cloud and more." },
  { icon: "🛒", title: "Full ingredients list", desc: "Every ingredient listed with where to buy it — no guessing, no failed shops." },
  { icon: "📖", title: "Step-by-step photos", desc: "Follow along page by page, exactly like we do it at the studio." },
  { icon: "🔧", title: "Troubleshooting guide", desc: "Too sticky? Too runny? Fixes for every common slime problem." },
  { icon: "✨", title: "Pro studio tips", desc: "The little tricks that make slime look (and feel) professional." },
  { icon: "📄", title: "Keep it forever", desc: "16-page PDF — download once, make slime for years to come." },
];

const STEPS = [
  { icon: "💳", title: "Buy the guide", desc: "One payment of £19.99 — no subscription, no catches." },
  { icon: "📩", title: "Check your email", desc: "The PDF lands in your inbox instantly — attached, plus a backup link." },
  { icon: "🫧", title: "Make slime tonight", desc: "Follow the recipes step-by-step and take your first batch home." },
];

const SLIME_PHOTOS = [
  { src: "/images/pink_slime_action.jpg.jpeg", alt: "Hands pulling pink slime apart", cls: "md:col-span-2 md:row-span-2 aspect-[4/3] md:aspect-auto" },
  { src: "/images/blue_slime_closeup.jpg.jpeg", alt: "Close-up of blue slime", cls: "aspect-square" },
  { src: "/images/purple_finished_slime.jpg.jpeg", alt: "Finished purple slime swirl", cls: "aspect-square" },
  { src: "/images/foam_beads.jpg.jpeg", alt: "Slime filled with foam beads", cls: "aspect-square" },
  { src: "/images/slime_studio_teal_slime.jpg.jpeg", alt: "Teal slime at the studio", cls: "aspect-square hidden md:block" },
];

const COMPARE = [
  { label: "Price", ebook: "£19.99 once", session: "£15 per person" },
  { label: "Time needed", ebook: "An evening at home", session: "45 mins at the studio" },
  { label: "Make unlimited batches", ebook: "Yes — forever", session: "One batch per visit" },
  { label: "Learn at your own pace", ebook: "Yes", session: "Guided by our team" },
  { label: "Mess & clean-up", ebook: "Your kitchen, your rules", session: "We handle it all" },
  { label: "Take slime home", ebook: "Every batch you make", session: "One creation per person" },
];

const FAQS = [
  { q: "How do I get the eBook after paying?", a: "Instantly. The PDF is attached to your confirmation email — plus a backup download link valid for 7 days. Check spam if it doesn't arrive within a few minutes." },
  { q: "What format is it?", a: "A 16-page PDF you can read on any phone, tablet or computer — and print out for the kitchen wall if you like." },
  { q: "Is it suitable for kids?", a: "The recipes are designed to be made together with adult supervision. Slime contains small-part ingredients, so under-3s shouldn't handle it — same rule as our studio sessions." },
  { q: "Can I get a refund?", a: "Because it's an instant digital download, purchases are non-refundable — but if anything goes wrong with your download, email us and we'll sort it out straight away." },
  { q: "Can I buy it as a gift?", a: "Yes! Just buy it with your own email and forward the confirmation email — or pair it with a Slime Studio gift card for the full experience." },
];

function BookMockup() {
  return (
    <div className="relative mx-auto w-60 sm:w-72">
      {/* Back cover / shadow stack */}
      <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-gradient-to-br from-bright-lavender/60 to-hot-pink/40 rotate-2" />
      <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-2xl bg-white/70 -rotate-1" />
      {/* Front cover */}
      <div className="relative aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl shadow-ink/25 bg-gradient-to-br from-bright-lavender via-sky-blue-light to-bright-lavender ring-1 ring-ink/10">
        <Image
          src="/images/slime_mixing.jpg.jpeg"
          alt="Slime being mixed at The Slime Studio"
          fill
          sizes="(max-width: 640px) 240px, 288px"
          className="object-cover opacity-85"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2b2350]/95 via-[#2b2350]/45 to-[#2b2350]/10" />
        <div className="absolute top-5 inset-x-0 text-center">
          <p className="text-white/85 text-[0.65rem] uppercase tracking-[0.25em]">The Slime Studio</p>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-6 text-center">
          <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-white/15 backdrop-blur flex items-center justify-center text-xl">🫧</div>
          <h1 className="font-display text-white text-2xl sm:text-[1.7rem] leading-tight">
            The Slime Studio<br />at Home Guide
          </h1>
          <p className="text-white/80 text-[0.8rem] mt-2">Make amazing slime in your own kitchen</p>
          <div className="mt-4 inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur px-3 py-1 text-[0.7rem] text-white font-medium">
            16-page PDF · Instant download
          </div>
        </div>
      </div>
      {/* Floating recipe card */}
      <div className="absolute -right-6 sm:-right-10 top-8 bg-white rounded-2xl shadow-xl shadow-ink/15 px-4 py-3 -rotate-6 w-36 sm:w-40">
        <p className="text-[0.6rem] uppercase tracking-wider text-ink-soft mb-1">Today&apos;s recipe</p>
        <p className="font-display text-[0.85rem] text-ink leading-tight">Cloud Slime</p>
        <div className="mt-2 space-y-1">
          {["Glue", "Foam beads", "Activator"].map((i) => (
            <div key={i} className="flex items-center gap-1.5 text-[0.65rem] text-ink-soft">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-blue-light/50" /> {i}
            </div>
          ))}
        </div>
      </div>
      {/* Floating rating card */}
      <div className="absolute -left-4 sm:-left-8 bottom-16 bg-white rounded-2xl shadow-xl shadow-ink/15 px-4 py-3 rotate-3">
        <div className="flex gap-0.5 text-amber-400 text-sm">★★★★★</div>
        <p className="text-[0.7rem] text-ink-soft mt-1">Loved by studio slime makers</p>
      </div>
    </div>
  );
}

function CheckoutCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-3xl p-6 md:p-8 shadow-xl shadow-ink/10 ring-1 ring-ink/[0.06]">
      {children}
    </div>
  );
}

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
  const [giftCardOpen, setGiftCardOpen] = useState(false);
  const [giftCardInput, setGiftCardInput] = useState("");
  const [giftCard, setGiftCard] = useState<{ code: string; balance: number; cover: number } | null>(null);
  const [giftCardError, setGiftCardError] = useState("");
  const [giftCardChecking, setGiftCardChecking] = useState(false);
  const handledReturn = useRef(false);
  const buyRef = useRef<HTMLDivElement | null>(null);

  const payable = Math.max(0, PRICE - (giftCard?.cover || 0));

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
    }
    // Payment succeeded — show success either way; the email is on its way.
    setStep("done");
  }

  async function applyGiftCard() {
    const code = giftCardInput.trim().toUpperCase();
    if (!code) return;
    setGiftCardError("");
    setGiftCardChecking(true);
    try {
      const res = await fetch(`/api/gift-card-redeem?code=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setGiftCardError(data.error || "Gift card not found");
      } else {
        const balance = Number(data.balance) || 0;
        const cover = Math.min(balance, PRICE);
        if (cover <= 0) {
          setGiftCardError("That gift card has no balance left");
        } else {
          setGiftCard({ code, balance, cover });
        }
      }
    } catch {
      setGiftCardError("Could not check that code — please try again");
    }
    setGiftCardChecking(false);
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
            giftCardCode: giftCard?.code || null,
            adSource: getAdSource(),
            gclid: getGclid(),
          }),
        });
        const data = await res.json();
        if (data.free) {
          setOrderNumber(data.orderNumber || "");
          trackPurchase(0, "GBP", data.orderNumber, email.trim());
          setStep("done");
          setLoading(false);
          return;
        }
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
          giftCardCode: giftCard?.code || null,
          adSource: getAdSource(),
          gclid: getGclid(),
          ...getMetaCookies(),
        }),
      });
      const data = await res.json();
      if (data.free) {
        setOrderNumber(data.orderNumber || "");
        trackPurchase(0, "GBP", data.orderNumber, email.trim());
        setStep("done");
        setLoading(false);
        return;
      }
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
      buyRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch {
      setError("Something went wrong — please try again");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-pagebg">
      <Navbar />

      {/* Hero */}
      <div className="relative w-full aspect-[16/8] md:aspect-[16/6] overflow-hidden bg-ink">
        <Image
          src="/images/slime_mixing.jpg.jpeg"
          alt="Hands mixing colourful slime at The Slime Studio"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2b2350]/85 via-[#2b2350]/40 to-[#2b2350]/20" />
        <div className="absolute inset-x-0 bottom-0 pb-10 md:pb-14 px-4 text-center">
          <p className="text-white/80 text-[0.75rem] uppercase tracking-[0.25em] mb-2">Digital eBook · Instant download</p>
          <h1 className="font-display text-[2rem] md:text-[3.2rem] text-white leading-tight mb-3">
            Make Amazing Slime<br className="hidden sm:block" /> at Home
          </h1>
          <p className="text-white/85 text-[0.95rem] md:text-[1.1rem] max-w-xl mx-auto mb-5">
            The Slime Studio at Home Guide — every recipe, ingredient and pro tip from the studio, in your kitchen.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur px-5 py-2.5 text-white text-[0.9rem] font-semibold">
              <span className="text-amber-300">★★★★★</span> £{PRICE.toFixed(2)}
            </span>
            <a href="#buy" className="btn-primary btn-book-now">
              Get the eBook
            </a>
          </div>
        </div>
      </div>

      <main>
        {/* Product + buy box */}
        <section id="buy" className="section px-4 scroll-mt-20">
          <div className="container max-w-6xl">
            {cancelled && step === "form" && (
              <div className="mb-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 text-sm text-center max-w-2xl mx-auto">
                Checkout was cancelled — no payment was taken. Your eBook is still here whenever you're ready.
              </div>
            )}

            <div className="grid lg:grid-cols-[1fr_1.1fr] gap-10 lg:gap-14 items-start">
              {/* Left — visual */}
              <div className="pt-6 lg:pt-10">
                <BookMockup />
                <div className="mt-16 lg:mt-24 grid grid-cols-3 gap-3 text-center max-w-sm mx-auto">
                  {[
                    ["16", "pages of slime gold"],
                    ["£19.99", "one-time price"],
                    ["∞", "slime for life"],
                  ].map(([big, small]) => (
                    <div key={small}>
                      <div className="font-display text-2xl text-ink">{big}</div>
                      <div className="text-[0.7rem] text-ink-soft mt-0.5">{small}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right — pitch + checkout */}
              <div ref={buyRef}>
                <p className="text-[0.8rem] uppercase tracking-[0.15em] text-ink-soft mb-2">What's inside</p>
                <h2 className="font-display text-[1.6rem] md:text-[2rem] text-ink mb-4 leading-tight">
                  Everything you need to make studio-quality slime at home
                </h2>
                <p className="text-ink-soft leading-relaxed mb-7">
                  We've packed everything we teach at studio sessions into one easy guide — so you can
                  skip the guesswork and get squishy on your first try.
                </p>

                <ul className="grid sm:grid-cols-2 gap-3 mb-8">
                  {PERKS.map((perk) => (
                    <li key={perk.title} className="flex items-start gap-3 bg-white/70 rounded-2xl p-4 border border-ink/5">
                      <span className="text-xl leading-none mt-0.5">{perk.icon}</span>
                      <span>
                        <span className="block font-display text-[0.9rem] text-ink">{perk.title}</span>
                        <span className="block text-[0.8rem] text-ink-soft mt-0.5 leading-snug">{perk.desc}</span>
                      </span>
                    </li>
                  ))}
                </ul>

                {step === "done" ? (
                  <CheckoutCard>
                    <div className="text-center py-4">
                      <div className="w-16 h-16 rounded-full bg-aquamarine/30 flex items-center justify-center mx-auto mb-6">
                        <span className="text-3xl">✓</span>
                      </div>
                      <h3 className="font-display text-2xl text-ink mb-3">You're all set!</h3>
                      <p className="text-ink-soft mb-2">
                        Thanks for buying The Slime Studio at Home Guide{orderNumber ? ` (${orderNumber})` : ""}.
                      </p>
                      <p className="text-ink-soft mb-6">
                        Your PDF is attached to the confirmation email going to <strong className="text-ink">{email}</strong> — plus a backup download link valid for 7 days.
                      </p>
                      <Link
                        href="/"
                        className="inline-block rounded-full bg-sky-blue-light text-ink font-semibold px-8 py-3 hover:opacity-90 transition-opacity"
                      >
                        Back to the studio
                      </Link>
                    </div>
                  </CheckoutCard>
                ) : step === "payment" ? (
                  <CheckoutCard>
                    <h3 className="font-display text-lg md:text-xl mb-1 text-center">Complete Your Payment</h3>
                    <p className="text-sm text-ink-soft text-center mb-1">
                      <strong className="text-ink">The Slime Studio at Home Guide</strong> (PDF eBook) · <strong className="text-ink">£{payable.toFixed(2)}</strong>
                    </p>
                    <p className="text-[0.8rem] text-ink-soft text-center mb-5">
                      Your PDF will be emailed to <strong className="text-ink">{email}</strong> instantly
                    </p>
                    <InlinePayment
                      clientSecret={clientSecret}
                      publishableKey={publishableKey}
                      amount={payable}
                      email={email}
                      onSuccess={() => {
                        trackPurchase(payable, "GBP", paymentIntentId, email);
                        confirmIntent(paymentIntentId);
                      }}
                      onCancel={() => setStep("form")}
                    />
                  </CheckoutCard>
                ) : (
                  <CheckoutCard>
                    <div className="flex items-baseline justify-between mb-5">
                      <div>
                        <div className="font-display text-2xl text-ink">£{PRICE.toFixed(2)}</div>
                        <div className="text-[0.8rem] text-ink-soft">one-time · instant PDF download</div>
                        {giftCard && (
                          <div className="text-[0.8rem] text-green-700 mt-1">
                            Gift card −£{giftCard.cover.toFixed(2)}
                            {payable > 0 && <span className="text-ink-soft"> · you pay £{payable.toFixed(2)}</span>}
                            {payable === 0 && <span> · free!</span>}
                          </div>
                        )}
                      </div>
                      <div className="text-right text-[0.75rem] text-ink-soft leading-tight">
                        <div className="flex gap-0.5 text-amber-400 justify-end">★★★★★</div>
                        <div className="mt-1">Secure checkout</div>
                      </div>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-3.5">
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        autoComplete="name"
                        className="w-full rounded-xl border border-ink/15 bg-pagebg px-4 py-3 text-ink focus:outline-none focus:ring-2 focus:ring-sky-blue-light"
                      />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email address — your download goes here"
                        autoComplete="email"
                        required
                        className="w-full rounded-xl border border-ink/15 bg-pagebg px-4 py-3 text-ink focus:outline-none focus:ring-2 focus:ring-sky-blue-light"
                      />

                      {/* Gift card */}
                      {giftCard ? (
                        <div className="flex items-center justify-between gap-3 rounded-xl bg-green-50 border border-green-200 px-4 py-3">
                          <div className="text-[0.85rem]">
                            <span className="font-semibold text-green-800">Gift card applied</span>
                            <span className="text-green-700"> · {giftCard.code} (−£{giftCard.cover.toFixed(2)})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setGiftCard(null); setGiftCardInput(""); setGiftCardError(""); }}
                            className="text-[0.8rem] font-medium text-green-800 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      ) : giftCardOpen ? (
                        <div className="rounded-xl border border-dashed border-ink/20 p-3 space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={giftCardInput}
                              onChange={(e) => setGiftCardInput(e.target.value.toUpperCase())}
                              placeholder="Gift card code"
                              className="flex-1 rounded-xl border border-ink/15 bg-pagebg px-4 py-2.5 text-sm uppercase tracking-wider text-ink focus:outline-none focus:ring-2 focus:ring-sky-blue-light"
                            />
                            <button
                              type="button"
                              onClick={applyGiftCard}
                              disabled={giftCardChecking || !giftCardInput.trim()}
                              className="rounded-xl bg-ink/[0.06] px-4 py-2.5 text-sm font-semibold text-ink hover:bg-ink/10 disabled:opacity-50"
                            >
                              {giftCardChecking ? "…" : "Apply"}
                            </button>
                          </div>
                          {giftCardError && <p className="text-[0.8rem] text-red-600">{giftCardError}</p>}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setGiftCardOpen(true)}
                          className="text-[0.85rem] font-medium text-hot-pink hover:underline"
                        >
                          🎁 Have a gift card? Apply it here
                        </button>
                      )}

                      {error && <p className="text-sm text-red-600">{error}</p>}

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-full bg-gradient-to-r from-amber-400 via-hot-pink to-fuchsia-500 text-white font-bold py-4 text-lg shadow-lg shadow-hot-pink/30 hover:shadow-xl hover:-translate-y-0.5 transition-all disabled:opacity-60 disabled:hover:translate-y-0"
                      >
                        {loading ? "One moment…" : payable === 0 ? "Get the eBook — Free with gift card" : `Get the eBook — £${payable.toFixed(2)}`}
                      </button>
                      <p className="text-center text-[0.75rem] text-ink-soft">
                        PDF attached to your email instantly
                      </p>
                      <PaymentBadges />
                    </form>
                  </CheckoutCard>
                )}

                <p className="mt-5 text-center text-sm text-ink-soft">
                  Rather make it in person?{" "}
                  <Link href="/booking" className="text-hot-pink font-medium hover:underline">
                    Book a slime making session →
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="section px-4">
          <div className="container max-w-4xl">
            <div className="flex items-center justify-center gap-3 mb-10">
              <span className="text-ink/40">↝</span>
              <h2 className="font-display text-[1.4rem] md:text-[1.7rem] text-ink">How It Works</h2>
              <span className="text-ink/40">↜</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              {STEPS.map((s, i) => (
                <div key={s.title} className="relative bg-white rounded-2xl p-6 border border-ink/5 text-center">
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-hot-pink text-white text-[0.8rem] font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <div className="text-3xl mb-3 mt-1">{s.icon}</div>
                  <h3 className="font-display text-[1rem] text-ink mb-1.5">{s.title}</h3>
                  <p className="text-[0.85rem] text-ink-soft leading-snug">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Slime gallery */}
        <section className="section px-4">
          <div className="container max-w-5xl">
            <div className="flex items-center justify-center gap-3 mb-3">
              <span className="text-ink/40">↝</span>
              <h2 className="font-display text-[1.4rem] md:text-[1.7rem] text-ink">Slime Worth Making</h2>
              <span className="text-ink/40">↜</span>
            </div>
            <p className="text-center text-[0.9rem] text-ink-soft mb-10">
              Every texture and colour in the guide — made fresh in your kitchen.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 md:grid-rows-2 gap-3 max-w-4xl mx-auto">
              {SLIME_PHOTOS.map((p) => (
                <div key={p.src} className={`relative rounded-2xl overflow-hidden bg-ink/5 ${p.cls}`}>
                  <Image src={p.src} alt={p.alt} fill sizes="(max-width: 768px) 50vw, 25vw" className="object-cover hover:scale-105 transition-transform duration-500" />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* eBook vs studio session */}
        <section className="bg-soft-pink py-14 md:py-16">
          <div className="container max-w-3xl">
            <div className="flex items-center justify-center gap-3 mb-3">
              <span className="text-ink/40">↝</span>
              <h2 className="font-display text-[1.4rem] md:text-[1.7rem] text-ink">eBook or Studio Session?</h2>
              <span className="text-ink/40">↜</span>
            </div>
            <p className="text-center text-[0.9rem] text-ink-soft mb-10">
              Honestly — they&apos;re not the same thing. Here&apos;s how they compare:
            </p>
            <div className="bg-white rounded-3xl border border-ink/5 overflow-hidden">
              <div className="grid grid-cols-[1fr_1fr_1fr] bg-ink/[0.04] text-[0.75rem] font-semibold uppercase tracking-wider text-ink-soft">
                <div className="px-4 py-3" />
                <div className="px-4 py-3 text-center text-hot-pink">The eBook</div>
                <div className="px-4 py-3 text-center">Studio session</div>
              </div>
              {COMPARE.map((row, i) => (
                <div key={row.label} className={`grid grid-cols-[1fr_1fr_1fr] text-[0.85rem] ${i % 2 === 0 ? "bg-white" : "bg-ink/[0.02]"}`}>
                  <div className="px-4 py-3 font-medium text-ink">{row.label}</div>
                  <div className="px-4 py-3 text-center text-ink">{row.ebook}</div>
                  <div className="px-4 py-3 text-center text-ink-soft">{row.session}</div>
                </div>
              ))}
            </div>
            <p className="text-center text-[0.85rem] text-ink-soft mt-6">
              Best of both? Buy the eBook <em>and</em> book a session — £15pp + £19.99 gets you the guide
              plus a guided studio experience.{" "}
              <Link href="/booking" className="text-hot-pink font-medium hover:underline">Book a session →</Link>
            </p>
          </div>
        </section>

        {/* Reviews */}
        <Testimonials showCta={false} />

        {/* FAQ */}
        <section className="section px-4">
          <div className="container max-w-2xl">
            <div className="flex items-center justify-center gap-3 mb-8">
              <span className="text-ink/40">↝</span>
              <h2 className="font-display text-[1.4rem] md:text-[1.7rem] text-ink">Before You Buy</h2>
              <span className="text-ink/40">↜</span>
            </div>
            <div className="space-y-3">
              {FAQS.map((f) => (
                <details key={f.q} className="bg-white rounded-2xl border border-ink/5 px-5 py-4 group">
                  <summary className="font-display text-[0.95rem] text-ink cursor-pointer list-none flex items-center justify-between gap-3">
                    {f.q}
                    <span className="text-ink-soft group-open:rotate-45 transition-transform text-lg leading-none">+</span>
                  </summary>
                  <p className="text-[0.9rem] text-ink-soft leading-relaxed mt-3">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Cross-sell */}
        <section className="section px-4">
          <div className="container max-w-4xl">
            <div className="grid sm:grid-cols-2 gap-4">
              <Link href="/booking" className="group bg-white rounded-3xl p-6 border border-ink/5 hover:shadow-xl hover:-translate-y-1 transition-all">
                <div className="text-3xl mb-3">🫧</div>
                <h3 className="font-display text-[1.1rem] text-ink mb-1.5">Prefer to make it in person?</h3>
                <p className="text-[0.88rem] text-ink-soft leading-snug mb-3">
                  Book a studio session — all the mess, none of the washing up. £15 per person.
                </p>
                <span className="text-[0.85rem] font-semibold text-hot-pink group-hover:underline">Book a session →</span>
              </Link>
              <Link href="/gift-card" className="group bg-white rounded-3xl p-6 border border-ink/5 hover:shadow-xl hover:-translate-y-1 transition-all">
                <div className="text-3xl mb-3">🎁</div>
                <h3 className="font-display text-[1.1rem] text-ink mb-1.5">Buying it as a gift?</h3>
                <p className="text-[0.88rem] text-ink-soft leading-snug mb-3">
                  Pair the eBook with a Slime Studio gift card — the perfect pressie, delivered by email.
                </p>
                <span className="text-[0.85rem] font-semibold text-hot-pink group-hover:underline">Get a gift card →</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="container my-6 md:my-14 px-4">
          <div className="bg-gradient-to-r from-hot-pink to-fuchsia-500 rounded-3xl p-8 md:p-12 text-center">
            <h2 className="font-display text-[1.5rem] md:text-[2.2rem] mb-3 text-on-accent">
              Ready to get squishy at home?
            </h2>
            <p className="text-white/90 text-[0.95rem] md:text-[1.05rem] mb-6">
              £{PRICE.toFixed(2)} · 16-page PDF · instant email delivery · yours forever
            </p>
            <a href="#buy" className="inline-block rounded-full bg-white text-hot-pink font-bold px-10 py-4 text-lg hover:bg-white/90 transition-colors">
              Get the eBook — £{PRICE.toFixed(2)}
            </a>
          </div>
        </section>
      </main>

      {/* Sticky mobile buy bar */}
      {step === "form" && (
        <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 backdrop-blur border-t border-ink/10 px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <div className="font-display text-lg text-ink leading-none">£{payable.toFixed(2)}</div>
            <div className="text-[0.7rem] text-ink-soft">Slime at Home Guide · PDF</div>
          </div>
          <a href="#buy" className="rounded-full bg-gradient-to-r from-amber-400 via-hot-pink to-fuchsia-500 text-white font-bold px-6 py-3 text-sm shadow-lg shadow-hot-pink/30">
            Buy Now
          </a>
        </div>
      )}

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
