import type { Metadata } from "next";
import EbookPageInner from "./EbookPageInner";
import { getSiteContent } from "@/lib/site-content";
import { EBOOK_PRICE } from "@/lib/ebook";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Slime Making eBook — Make Slime at Home | The Slime Studio",
  description:
    "Learn to make amazing slime at home with The Slime Studio at Home Guide — our step-by-step slime making eBook. Recipes, ingredients and pro tips from the studio. Instant PDF download.",
  alternates: { canonical: "https://theslimestudio.co.uk/ebook" },
  openGraph: {
    title: "Slime Making eBook — The Slime Studio at Home Guide",
    description:
      "Step-by-step slime making eBook from The Slime Studio. Recipes, ingredients and pro tips — instant PDF download.",
    url: "https://theslimestudio.co.uk/ebook",
    type: "website",
  },
};

export default async function EbookPage() {
  const c = await getSiteContent();
  const parsed = parseFloat(c.ebook_price || "");
  const price = Number.isFinite(parsed) && parsed > 0 && parsed < 1000 ? parsed : EBOOK_PRICE;
  const settings = {
    price,
    tagline: c.ebook_tagline || "",
    coverImage: c.ebook_cover_image || "/images/slime_mixing.jpg.jpeg",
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
      price: price.toFixed(2),
      priceCurrency: "GBP",
      availability: "https://schema.org/InStock",
      url: "https://theslimestudio.co.uk/ebook",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <EbookPageInner settings={settings} />
    </>
  );
}
