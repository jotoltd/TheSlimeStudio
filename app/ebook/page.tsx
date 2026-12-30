import type { Metadata } from "next";
import EbookPageInner from "./EbookPageInner";

export const metadata: Metadata = {
  title: "Slime Making eBook — Make Slime at Home | The Slime Studio",
  description:
    "Learn to make amazing slime at home with The Slime Studio at Home Guide — our £19.99 step-by-step slime making eBook. Recipes, ingredients and pro tips from the studio. Instant PDF download.",
  alternates: { canonical: "https://theslimestudio.co.uk/ebook" },
  openGraph: {
    title: "Slime Making eBook — The Slime Studio at Home Guide",
    description:
      "Step-by-step slime making eBook from The Slime Studio. Recipes, ingredients and pro tips — £19.99, instant PDF download.",
    url: "https://theslimestudio.co.uk/ebook",
    type: "website",
  },
};

const productJsonLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "The Slime Studio at Home Guide",
  description:
    "Step-by-step slime making eBook with recipes, ingredients and pro tips from The Slime Studio.",
  brand: { "@type": "Brand", name: "The Slime Studio" },
  offers: {
    "@type": "Offer",
    price: "19.99",
    priceCurrency: "GBP",
    availability: "https://schema.org/InStock",
    url: "https://theslimestudio.co.uk/ebook",
  },
};

export default function EbookPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <EbookPageInner />
    </>
  );
}
