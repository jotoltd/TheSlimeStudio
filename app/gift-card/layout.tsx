import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Gift Cards — Slime Studio Experience Vouchers",
  description:
    "Buy a Slime Studio gift card — the perfect present for kids and families in Norfolk. Instant email delivery, valid on sessions, parties and the shop.",
  alternates: { canonical: "https://theslimestudio.co.uk/gift-card" },
  openGraph: {
    title: "Slime Studio Gift Cards — The Gift That's an Experience",
    description:
      "Instant-delivery gift cards for slime-making sessions, parties and the shop at The Slime Studio in Holt, Norfolk.",
    url: "https://theslimestudio.co.uk/gift-card",
  },
};

const giftCardSchema = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Slime Studio Gift Card",
  description:
    "Gift card for The Slime Studio, Holt, Norfolk — redeemable against slime-making sessions, birthday parties and shop products. Instant email delivery, from £10.",
  brand: { "@type": "Brand", name: "The Slime Studio" },
  image: "https://theslimestudio.co.uk/images/logo-email.png",
  offers: {
    "@type": "AggregateOffer",
    lowPrice: "10",
    highPrice: "500",
    priceCurrency: "GBP",
    availability: "https://schema.org/InStock",
    url: "https://theslimestudio.co.uk/gift-card",
    seller: { "@type": "LocalBusiness", name: "The Slime Studio", url: "https://theslimestudio.co.uk" },
  },
};

export default function GiftCardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(giftCardSchema) }}
      />
      {children}
    </>
  );
}
