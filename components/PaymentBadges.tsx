const BADGES = [
  { src: "/images/pay-visa.svg", alt: "Visa" },
  { src: "/images/pay-mastercard.svg", alt: "Mastercard" },
  { src: "/images/pay-amex.svg", alt: "American Express" },
  { src: "/images/pay-applepay.svg", alt: "Apple Pay" },
  { src: "/images/pay-googlepay.svg", alt: "Google Pay" },
];

// Payment-method trust badges — shown at the pay button so customers see
// upfront which methods they can use.
export default function PaymentBadges({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center justify-center gap-1.5 ${className}`} aria-label="Accepted payment methods">
      {BADGES.map((b) => (
        <span
          key={b.src}
          className="inline-flex items-center justify-center h-12 min-w-[72px] px-3 rounded-xl bg-white border border-ink/10 shadow-sm"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.src} alt={b.alt} className="h-7 w-auto max-w-[68px] object-contain" loading="lazy" />
        </span>
      ))}
    </div>
  );
}
