"use client";

import { useEffect, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, ExpressCheckoutElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { stashPurchaseEmail } from "@/lib/ad-tracking";
import PaymentBadges from "@/components/PaymentBadges";

let stripePromise: Promise<Stripe | null> | null = null;
let stripePromiseKey: string = "";

function loadStripeInstance(key: string): Promise<Stripe | null> {
  if (!stripePromise || stripePromiseKey !== key) {
    stripePromiseKey = key;
    stripePromise = loadStripe(key);
  }
  return stripePromise;
}

function PaymentForm({
  amount,
  email,
  onSuccess,
  onCancel,
}: {
  clientSecret: string;
  amount: number;
  email?: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const [expressReady, setExpressReady] = useState(false);

  async function confirmPayment() {
    if (!stripe || !elements) return false;

    // Keep the email for the post-3DS-redirect conversion event
    if (email) stashPurchaseEmail(email);

    const { error } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: {
        return_url: typeof window !== "undefined" ? window.location.href : "",
      },
    });

    if (error) {
      setErrMsg(error.message || "Payment failed. Please try again.");
      return false;
    }
    return true;
  }

  async function handlePay(e: React.FormEvent) {
    e.preventDefault();
    setProcessing(true);
    setErrMsg("");
    if (await confirmPayment()) {
      onSuccess();
    } else {
      setProcessing(false);
    }
  }

  return (
    <form onSubmit={handlePay} className="space-y-4">
      {/* Dedicated Apple Pay / Google Pay button — easier to spot than the
          wallet tabs inside PaymentElement. Renders nothing when the device
          isn't eligible (no Wallet card, unsupported browser). */}
      <ExpressCheckoutElement
        onConfirm={async () => {
          if (await confirmPayment()) onSuccess();
        }}
        onReady={(e) => setExpressReady(!!e.availablePaymentMethods)}
      />
      {expressReady && (
        <div className="flex items-center gap-3 text-[0.75rem] text-ink-soft">
          <span className="flex-1 border-t border-ink/10" />
          or pay with card
          <span className="flex-1 border-t border-ink/10" />
        </div>
      )}
      <PaymentElement options={{ layout: "tabs", wallets: { applePay: "never", googlePay: "never" } }} />
      {errMsg && (
        <div className="bg-red-100 text-red-700 text-sm rounded-xl p-3">{errMsg}</div>
      )}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={processing}
          className="text-sm text-ink-soft hover:text-ink transition-colors"
        >
          ← Back
        </button>
        <button
          type="submit"
          disabled={!stripe || processing}
          className="btn-primary disabled:opacity-60 flex-1 justify-center"
        >
          {processing ? "Processing..." : `Pay £${amount.toFixed(2)}`}
        </button>
      </div>
      <PaymentBadges />
    </form>
  );
}

export default function InlinePayment({
  clientSecret,
  publishableKey,
  amount,
  email,
  onSuccess,
  onCancel,
}: {
  clientSecret: string;
  publishableKey: string;
  amount: number;
  email?: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [stripe, setStripe] = useState<Stripe | null>(null);

  // MaintenanceGate sets data-theme before children mount; match the Payment
  // Element (an iframe we can't restyle) to the active site theme.
  const themeAttr =
    typeof document !== "undefined" ? document.documentElement.dataset.theme ?? "" : "";
  const dark = themeAttr === "halloween" || themeAttr === "lab" || themeAttr === "xmas";
  const accent =
    themeAttr === "halloween" ? "#ff7a1a" :
    themeAttr === "lab" ? "#4ade80" :
    themeAttr === "xmas" ? "#dc2626" : "#64d8ec";

  useEffect(() => {
    if (publishableKey) {
      loadStripeInstance(publishableKey).then(setStripe);
    }
  }, [publishableKey]);

  if (!stripe || !clientSecret) {
    return (
      <div className="py-8 text-center text-ink-soft text-sm">Loading payment form...</div>
    );
  }

  return (
    <Elements
      stripe={stripe}
      options={{
        clientSecret,
        appearance: {
          theme: dark ? "night" : "stripe",
          variables: {
            colorPrimary: accent,
            borderRadius: "12px",
          },
          // Stripe's defaults render inputs grey — force them to match the
          // site's white fields with a subtle ink border + sky focus ring.
          // Only for light themes; night theme already styles itself.
          ...(!dark && {
            rules: {
              ".Input": {
                backgroundColor: "#ffffff",
                border: "2px solid rgba(33, 27, 61, 0.15)",
                boxShadow: "none",
                color: "#211b3d",
              },
              ".Input:focus": {
                border: "2px solid #64d8ec",
                boxShadow: "none",
              },
              ".Input::placeholder": {
                color: "rgba(90, 82, 120, 0.6)",
              },
              ".Label": {
                color: "#211b3d",
                fontWeight: "500",
              },
              ".Tab": {
                backgroundColor: "#ffffff",
                border: "1px solid rgba(33, 27, 61, 0.15)",
                boxShadow: "none",
              },
              ".Tab:hover": {
                border: "1px solid rgba(33, 27, 61, 0.3)",
              },
              ".Tab--selected": {
                border: "1px solid #64d8ec",
                boxShadow: "0 0 0 1px #64d8ec",
              },
              ".Block": {
                backgroundColor: "transparent",
                boxShadow: "none",
              },
            },
          }),
        },
      }}
    >
      <PaymentForm
        clientSecret={clientSecret}
        amount={amount}
        email={email}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />
    </Elements>
  );
}
