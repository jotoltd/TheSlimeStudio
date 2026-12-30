"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageSkeleton from "@/components/PageSkeleton";

function EbookSuccessInner() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const sumupRef = searchParams.get("ref");
  const [status, setStatus] = useState<"loading" | "paid" | "pending" | "error">("loading");
  const [orderNumber, setOrderNumber] = useState("");

  useEffect(() => {
    async function confirm() {
      if (!sessionId && !sumupRef) {
        setStatus("error");
        return;
      }
      try {
        const res = await fetch(`/api/ebook-confirm?${sessionId ? `session_id=${sessionId}` : `ref=${sumupRef}`}`);
        const data = await res.json();
        if (res.ok && data.ok) {
          setOrderNumber(data.orderNumber || "");
          setStatus("paid");
        } else {
          // Webhook may still be settling — retry a couple of times.
          setTimeout(() => {
            fetch(`/api/ebook-confirm?${sessionId ? `session_id=${sessionId}` : `ref=${sumupRef}`}`)
              .then((r) => r.json())
              .then((d) => {
                if (d.ok) {
                  setOrderNumber(d.orderNumber || "");
                  setStatus("paid");
                } else {
                  setStatus("pending");
                }
              })
              .catch(() => setStatus("pending"));
          }, 4000);
        }
      } catch {
        setStatus("pending");
      }
    }
    confirm();
  }, [sessionId, sumupRef]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-blue-light/20 via-card to-bright-lavender/20">
      <Navbar />
      <main className="max-w-lg mx-auto px-4 py-20 text-center">
        {status === "loading" && (
          <>
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-blue-light mx-auto mb-4"></div>
            <p className="text-ink-soft">Confirming your payment...</p>
          </>
        )}

        {status === "paid" && (
          <>
            <div className="w-16 h-16 rounded-full bg-aquamarine/30 flex items-center justify-center mx-auto mb-6">
              <span className="text-3xl">✓</span>
            </div>
            <h1 className="font-display text-3xl text-ink mb-3">You're all set!</h1>
            <p className="text-ink-soft mb-2">
              Thanks for buying The Slime Studio at Home Guide{orderNumber ? ` (${orderNumber})` : ""}.
            </p>
            <p className="text-ink-soft mb-8">
              Your download link is on its way to your email — it should arrive within a minute.
              Check your spam folder if you don't see it.
            </p>
            <Link
              href="/"
              className="inline-block rounded-full bg-sky-blue-light text-ink font-semibold px-8 py-3 hover:opacity-90 transition-opacity"
            >
              Back to the studio
            </Link>
          </>
        )}

        {status === "pending" && (
          <>
            <h1 className="font-display text-3xl text-ink mb-3">Payment received</h1>
            <p className="text-ink-soft mb-8">
              We're just finishing up your order — your download link will be emailed to you shortly.
            </p>
            <Link href="/" className="text-hot-pink font-medium hover:underline">
              Back to the studio →
            </Link>
          </>
        )}

        {status === "error" && (
          <>
            <h1 className="font-display text-3xl text-ink mb-3">Hmm, something went wrong</h1>
            <p className="text-ink-soft mb-8">
              We couldn't confirm your order. If you completed payment, don't worry — check your email
              for the download link, or contact us and we'll sort it out.
            </p>
            <Link href="/contact" className="text-hot-pink font-medium hover:underline">
              Contact us →
            </Link>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default function EbookSuccessPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EbookSuccessInner />
    </Suspense>
  );
}
