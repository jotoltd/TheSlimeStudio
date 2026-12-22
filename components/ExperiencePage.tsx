import Image from "next/image";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { STUDIO_ADDRESS, STUDIO_MAPS_URL } from "@/lib/supabase";
import type { ExperienceConfig } from "@/lib/experiences";

const SITE_URL = "https://theslimestudio.co.uk";

export default function ExperiencePage({ exp }: { exp: ExperienceConfig }) {
  const bookingHref = `/booking?session=${exp.session}`;
  const otherSession = exp.session === "slime" ? "squishy" : "slime";
  const otherName = exp.session === "slime" ? "Squishy Making" : "Slime Making";
  const otherHref = exp.session === "slime" ? "/squishy-making" : "/slime-making";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: `${exp.name} Experience`,
        description: exp.metaDescription,
        url: `${SITE_URL}/${exp.slug}`,
        provider: {
          "@type": "LocalBusiness",
          name: "The Slime Studio",
          address: STUDIO_ADDRESS,
        },
        offers: {
          "@type": "Offer",
          price: exp.priceLabel.replace("£", ""),
          priceCurrency: "GBP",
          description: `Per person, ${exp.durationLabel.toLowerCase()}`,
          availability: "https://schema.org/InStock",
        },
        areaServed: "Norfolk, UK",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: exp.name, item: `${SITE_URL}/${exp.slug}` },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />

      {/* Hero */}
      <div className="relative w-full aspect-[16/7] md:aspect-[16/5] overflow-hidden bg-ink">
        <Image
          src={exp.heroImage}
          alt={exp.heroAlt}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
      </div>

      {/* Intro */}
      <section className="bg-pagebg text-center py-10 md:py-16 px-4">
        <div className="container max-w-2xl">
          <h1 className="font-display text-[1.5rem] md:text-[2.6rem] leading-[1.2] mb-3 text-ink">
            {exp.name} Experience
          </h1>
          <p className="text-[0.95rem] md:text-[1.05rem] text-ink/80 leading-relaxed mb-5">
            {exp.intro}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mb-5">
            <span className="inline-block rounded-full px-4 py-1.5 text-[0.85rem] font-semibold bg-hot-pink text-on-accent">
              {exp.priceLabel} per person
            </span>
            <span className="inline-block rounded-full px-4 py-1.5 text-[0.85rem] font-semibold bg-sky-blue-light/20 text-ink">
              {exp.durationLabel}
            </span>
            <span className="inline-block rounded-full px-4 py-1.5 text-[0.85rem] font-semibold bg-bright-lavender/20 text-ink">
              Holt, Norfolk
            </span>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href={bookingHref} className="btn-primary btn-book-now">
              Book {exp.name} — {exp.priceLabel}
            </Link>
            <a
              href={STUDIO_MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-white/60 rounded-full px-5 py-3 text-[0.9rem] text-ink hover:bg-white/90 transition-colors"
            >
              <span>📍</span>
              <span className="font-medium">{STUDIO_ADDRESS}</span>
            </a>
          </div>
        </div>
      </section>

      {/* What's included */}
      <section className="bg-soft-pink py-14 md:py-16">
        <div className="container max-w-4xl">
          <div className="flex items-center justify-center gap-3 mb-3">
            <span className="text-ink/40">↝</span>
            <h2 className="font-display text-[1.4rem] md:text-[1.7rem] text-ink">What&apos;s Included</h2>
            <span className="text-ink/40">↜</span>
          </div>
          <p className="text-center text-[0.9rem] text-ink-soft mb-9">
            Our team guides you through every step — everything you need is provided.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5">
            {exp.includes.map((item, i) => (
              <div
                key={item.title}
                className="bg-white/80 rounded-2xl p-5 md:p-6 border border-ink/5 flex items-start gap-4"
              >
                <span className="flex-shrink-0 w-9 h-9 rounded-full bg-hot-pink/15 text-hot-pink font-display text-[0.95rem] grid place-items-center">
                  {i + 1}
                </span>
                <div>
                  <div className="font-display text-[0.95rem] text-ink">{item.title}</div>
                  <div className="text-[0.85rem] text-ink-soft mt-0.5">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Gallery */}
      <section className="section">
        <div className="container">
          <div className="text-center mb-10">
            <h2 className="font-display text-[1.5rem] md:text-[2rem] text-ink">Inside the Studio</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 max-w-4xl mx-auto">
            {exp.gallery.map((g) => (
              <div key={g.src} className="relative aspect-square rounded-2xl overflow-hidden bg-ink/5">
                <Image src={g.src} alt={g.alt} fill sizes="(max-width: 768px) 50vw, 33vw" className="object-cover" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Combo upsell + other experience */}
      <section className="section">
        <div className="container max-w-3xl">
          <div className="bg-gradient-to-r from-bright-lavender/20 via-sky-blue-light/20 to-hot-pink/15 rounded-3xl p-6 md:p-10 border-2 border-ink/5">
            <h2 className="font-display text-[1.3rem] md:text-[1.6rem] text-ink mb-2 text-center">
              Can&apos;t decide? Do both.
            </h2>
            <p className="text-center text-[0.95rem] text-ink-soft mb-6">
              Our <strong className="text-ink">Slime &amp; Squishy combo</strong> is £25 per person for a full hour —
              make your own slime <em>and</em> squishy, and take both home.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link href="/booking?session=combo" className="btn-primary btn-book-now">
                Book the Combo — £25
              </Link>
              <Link
                href={otherHref}
                className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-[0.9rem] font-medium text-ink bg-white/70 hover:bg-white transition-colors"
              >
                Or try {otherName} instead →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="bg-soft-pink py-14 md:py-16">
        <div className="container max-w-2xl">
          <div className="flex items-center justify-center gap-3 mb-8">
            <span className="text-ink/40">↝</span>
            <h2 className="font-display text-[1.4rem] md:text-[1.7rem] text-ink">Good to Know</h2>
            <span className="text-ink/40">↜</span>
          </div>
          <div className="space-y-3">
            {exp.faqs.map((f) => (
              <details
                key={f.q}
                className="bg-white rounded-2xl border border-ink/5 px-5 py-4 group"
              >
                <summary className="font-display text-[0.95rem] text-ink cursor-pointer list-none flex items-center justify-between gap-3">
                  {f.q}
                  <span className="text-ink-soft group-open:rotate-45 transition-transform text-lg leading-none">+</span>
                </summary>
                <p className="text-[0.9rem] text-ink-soft leading-relaxed mt-3">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="text-center text-[0.85rem] text-ink-soft mt-6">
            Sessions are booked on the hour. Walk-ins are always welcome, subject to availability.{" "}
            <Link href="/faqs" className="text-hot-pink font-medium hover:underline">More FAQs →</Link>
          </p>
        </div>
      </section>

      {/* Final CTA */}
      <section className="container my-10 md:my-20 px-4">
        <div className="bg-gradient-to-r from-hot-pink to-fuchsia-500 rounded-3xl p-8 md:p-12 text-center">
          <h2 className="font-display text-[1.5rem] md:text-[2.4rem] mb-3 text-on-accent">
            Ready to get squishy?
          </h2>
          <p className="text-white/90 text-[0.95rem] md:text-[1.05rem] mb-6">
            {exp.priceLabel} per person · {exp.durationLabel} · up to 15 per slot
          </p>
          <Link href={bookingHref} className="btn-primary btn-book-now">
            Book {exp.name}
          </Link>
        </div>
      </section>

      <Footer />
    </>
  );
}
