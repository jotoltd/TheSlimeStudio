"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { trackPurchase } from "@/lib/ad-tracking";
import PageSkeleton from "@/components/PageSkeleton";

type GiftCardInfo = {
  code: string;
  amount: number;
  expiryDate: string | null;
  recipientName?: string | null;
  purchaserEmail?: string;
};

function GiftCardSuccessInner() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const sumupRef = searchParams.get("ref");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [giftCards, setGiftCards] = useState<GiftCardInfo[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const tracked = useRef(false);

  useEffect(() => {
    async function loadGiftCard() {
      if (!sessionId && !sumupRef) {
        setError("No session ID found");
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(`/api/gift-card-success?${sessionId ? `session_id=${sessionId}` : `ref=${sumupRef}`}`);
        const data = await res.json();
        if (data.error) {
          setError(data.error);
        } else {
          const cards: GiftCardInfo[] = data.giftCards?.length
            ? data.giftCards
            : data.giftCard
              ? [data.giftCard]
              : [];
          setGiftCards(cards);
          if (!tracked.current && cards.length > 0) {
            tracked.current = true;
            const total = cards.reduce((s, c) => s + (Number(c.amount) || 0), 0);
            trackPurchase(total, "GBP", cards.map((c) => c.code).join(","), cards[0]?.purchaserEmail);
          }
        }
      } catch {
        setError("Failed to load gift card details");
      }
      setLoading(false);
    }

    loadGiftCard();
  }, [sessionId, sumupRef]);

  function copyCode(code: string) {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-blue-light/20 via-card to-bright-lavender/20 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-blue-light mx-auto mb-4"></div>
          <p className="text-ink-soft">Loading your gift card...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-blue-light/20 via-card to-bright-lavender/20 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center">
          <div className="text-red-500 text-5xl mb-4">⚠️</div>
          <h1 className="font-display text-2xl text-ink mb-3">Something went wrong</h1>
          <p className="text-ink-soft mb-6">{error}</p>
          <a href="/gift-card" className="inline-block px-6 py-3 rounded-xl bg-sky-blue-light text-ink font-semibold text-sm hover:opacity-90">
            Try Again
          </a>
        </div>
      </div>
    );
  }

  const firstExpiry = giftCards.find((c) => c.expiryDate)?.expiryDate || null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-blue-light/20 via-card to-bright-lavender/20 flex items-center justify-center px-4 py-12">
      <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center">
        <div className="text-green-500 text-5xl mb-4">🎉</div>
        <h1 className="font-display text-2xl text-ink mb-3">
          {giftCards.length > 1 ? `${giftCards.length} Gift Cards Purchased!` : "Gift Card Purchased!"}
        </h1>
        <p className="text-ink-soft mb-6">
          {giftCards.length > 1
            ? "Your gift cards are ready. Here are the details:"
            : "Your gift card is ready. Here are the details:"}
        </p>

        {giftCards.length > 0 && (
          <div className="space-y-3 mb-6">
            {giftCards.map((card) => (
              <div key={card.code} className="bg-gradient-to-br from-sky-blue-light/10 to-bright-lavender/10 rounded-xl p-5 border-2 border-ink/10">
                <div className="text-sm text-ink-soft mb-1">Gift Card Code</div>
                <div className="font-display text-2xl text-ink mb-2 tracking-wider">{card.code}</div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-ink-soft mb-0.5">Balance</div>
                    <div className="font-display text-xl text-ink">£{card.amount.toFixed(2)}</div>
                  </div>
                  <button
                    onClick={() => copyCode(card.code)}
                    className="px-4 py-2 rounded-lg bg-sky-blue-light text-ink text-xs font-semibold hover:opacity-90"
                  >
                    {copiedCode === card.code ? "Copied!" : "Copy"}
                  </button>
                </div>
                {card.recipientName && (
                  <div className="text-xs text-ink-soft mt-2">For {card.recipientName}</div>
                )}
              </div>
            ))}
            {firstExpiry && (
              <div className="text-sm text-ink-soft pt-2">
                Valid until {new Date(firstExpiry).toLocaleDateString("en-GB")}
              </div>
            )}
          </div>
        )}

        <div className="space-y-3 mb-6 text-left text-sm text-ink-soft">
          <p>• Gift cards are valid for 3 months from the date of purchase</p>
          <p>• Use at checkout for bookings or shop orders</p>
          <p>• Share each code with its recipient — we&apos;ve also emailed them to you</p>
        </div>

        <Link href="/booking" className="block w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-hot-pink to-fuchsia-500 text-white font-semibold text-sm mb-4 hover:opacity-90 transition-opacity">
          Treat yourself too — book a session →
        </Link>

        <div className="space-y-3">
          {giftCards.length === 1 && (
            <Link href="/gift-card/balance" className="block text-center text-sky-blue-light text-sm hover:underline">
              Check Balance
            </Link>
          )}
          <Link href="/" className="block text-center text-ink-soft text-sm hover:underline">
            Return to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function GiftCardSuccessPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GiftCardSuccessInner />
    </Suspense>
  );
}
