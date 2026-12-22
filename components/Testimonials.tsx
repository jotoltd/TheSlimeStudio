import Link from "next/link";
import { GOOGLE_REVIEWS_URL } from "@/lib/supabase";

// Real Google reviews — keep quotes verbatim, trim with ellipses where needed.
const REVIEWS = [
  {
    quote:
      "I visited The Slime Studio today with my daughter and absolutely loved it! The hour-long session was just the right amount of time… The staff were fantastic – so friendly, welcoming and helpful. It's a lovely little family-run business.",
    name: "Claire Dack",
  },
  {
    quote:
      "We've been twice and had a great time and made high quality slime. My children love all the charms and the sensory experience. Staff are very friendly and helpful.",
    name: "Katie Partridge",
  },
  {
    quote:
      "What a little gem! Fantastic place! My daughter loved her party. Lovely family running it and we will definitely go back soon.",
    name: "Claire Cox",
  },
  {
    quote:
      "We had a great time! It's hard to find something on a weekend for all 4 children varying ages! Everyone enjoyed it so much. Lady and son were so patient with us. Will be back",
    name: "Lauren Price",
  },
];

// Review schema helps Google show star ratings in search results.
const reviewSchema = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: "The Slime Studio",
  url: "https://theslimestudio.co.uk",
  aggregateRating: {
    "@type": "AggregateRating",
    ratingValue: "5.0",
    reviewCount: "8",
    bestRating: "5",
    worstRating: "1",
  },
  review: REVIEWS.map((r) => ({
    "@type": "Review",
    reviewRating: { "@type": "Rating", ratingValue: "5", bestRating: "5" },
    author: { "@type": "Person", name: r.name },
    reviewBody: r.quote,
  })),
};

export default function Testimonials({ showCta = true }: { showCta?: boolean }) {
  return (
    <section className="section">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(reviewSchema) }}
      />
      <div className="container">
        <div className="text-center mb-10 reveal">
          <h2 className="font-display text-[1.8rem] md:text-[2.6rem] mt-4 mb-3 text-ink">
            What Parents Say
          </h2>
          <p className="text-[1.05rem] text-ink-soft">
            <span className="text-amber-500 tracking-wide" aria-hidden="true">
              ★★★★★
            </span>{" "}
            5.0 on Google —{" "}
            <a
              href={GOOGLE_REVIEWS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-hot-pink font-medium hover:underline"
            >
              read more reviews
            </a>
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6 max-w-4xl mx-auto">
          {REVIEWS.map((r) => (
            <figure
              key={r.name}
              className="reveal bg-white rounded-[16px] md:rounded-[20px] p-5 md:p-7 shadow-sm flex flex-col"
            >
              <div className="text-amber-500 text-[0.9rem] tracking-wide mb-3" aria-label="5 out of 5 stars">
                ★★★★★
              </div>
              <blockquote className="text-ink-soft text-[0.9rem] md:text-[0.95rem] leading-relaxed flex-1">
                “{r.quote}”
              </blockquote>
              <figcaption className="mt-4 text-[0.8rem] font-semibold text-ink">
                {r.name}
                <span className="font-normal text-ink-soft"> · Google review</span>
              </figcaption>
            </figure>
          ))}
        </div>
        {showCta && (
          <div className="text-center mt-10 reveal">
            <Link href="/booking" className="btn-primary btn-book-now">
              Book Your Slot
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
