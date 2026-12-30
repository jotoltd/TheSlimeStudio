import Link from "next/link";
import Image from "next/image";
import { preload } from "react-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Testimonials from "@/components/Testimonials";
import LightboxGallery from "@/components/LightboxGallery";
import RefCapture from "@/components/RefCapture";
import { STUDIO_MAPS_URL, PARKING_NOTE, supabaseAdmin } from "@/lib/supabase";
import { getSiteContent } from "@/lib/site-content";

// Re-validate every minute so dashboard content edits appear quickly while
// the HTML still ships fully rendered (no client fetch-and-swap reflow).
export const revalidate = 60;

export default async function HomePage() {
  const [c, shopRes, faqsRes, bookingsRes] = await Promise.all([
    getSiteContent(),
    // On error keep the old behaviour (show Shop) rather than hiding the
    // button because of a transient DB hiccup.
    (async () => {
      try {
        return await supabaseAdmin.from("shop_settings").select("live").eq("id", 1).maybeSingle();
      } catch {
        return { data: null, error: { message: "shop_settings lookup failed" } };
      }
    })(),
    // Homepage FAQ teaser — first few visible FAQs, "more" links to /faqs.
    supabaseAdmin
      .from("faqs")
      .select("question, answer")
      .eq("is_visible", true)
      .order("sort_order", { ascending: true })
      .limit(6),
    // Social-proof stats: sessions hosted + total slime makers (people column).
    supabaseAdmin
      .from("bookings")
      .select("people")
      .eq("payment_status", "paid")
      .limit(1000),
  ]);
  const shopLive = shopRes.error ? true : !!shopRes.data?.live;
  const homeFaqs = (faqsRes.data || []) as { question: string; answer: string }[];
  const paidBookings = bookingsRes.data || [];
  const sessionsCount = paidBookings.length;
  const makersCount = paidBookings.reduce((sum, b) => sum + (Number(b.people) || 0), 0);
  // Hero backdrop is a CSS background rather than <Image fill>: as an LCP
  // candidate the absolute-positioned image kept re-stamping its paint time
  // every time the header reflowed (font swaps, content fetches, hydration),
  // landing the recorded LCP at 5-7s. As decoration it loads just as fast and
  // stops competing with the round logo for LCP.
  preload("/_next/image?url=%2Fimages%2Fslime_mixing.jpg.jpeg&w=1080&q=60", {
    as: "image",
    fetchPriority: "high",
  });

  return (
    <>
      <RefCapture />
      <Navbar />

      {/* Hero */}
      <header className="relative pt-[40px] pb-[50px] md:pt-[60px] md:pb-[70px] overflow-hidden text-center">
        <div
          className="absolute inset-0 z-[1] bg-cover bg-center"
          role="img"
          aria-label="Children mixing colourful slime at The Slime Studio in Holt, Norfolk"
          style={{
            backgroundImage:
              "url('/_next/image?url=%2Fimages%2Fslime_mixing.jpg.jpeg&w=1080&q=60')",
          }}
        >
          <div className="hero-overlay absolute inset-0" />
        </div>
        <div className="container relative z-[2]">
          <div className="max-w-lg mx-auto">
            <Image
              src="/images/logo.webp"
              alt="The Slime Studio — Make Your Own Slime"
              width={480}
              height={480}
              priority
              sizes="(max-width: 768px) 240px, 480px"
              className="w-full max-w-[240px] md:max-w-[480px] mx-auto mb-6 md:mb-10 object-contain rounded-full shadow-lg bg-white"
            />
            <div className="xmas-hero-badge">🎄 Christmas at the Slime Studio 🎄</div>
            <h1 className="font-display text-[1.5rem] md:text-[2.4rem] leading-[1.15] mb-4 md:mb-5 text-ink">
              {c.hero_title}
            </h1>
            <p className="text-[0.95rem] md:text-[1.05rem] text-ink/80 mb-6 md:mb-8 max-w-[480px] mx-auto leading-relaxed">
              {c.hero_text}
            </p>
            <div className="flex gap-4 flex-wrap justify-center">
              <Link
                href="/booking"
                className="btn-primary btn-book-now"
              >
                Book Now
              </Link>
              <Link
                href="/gift-card"
                className="btn-secondary"
              >
                🎁 Gift Cards
              </Link>
              {shopLive && (
                <Link
                  href="/shop"
                  className="btn-secondary"
                >
                  Shop
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Brief Intro */}
      <section className="section text-center">
        <div className="container max-w-2xl">
          <h2 className="font-display text-[1.8rem] md:text-[2.6rem] mt-4 mb-4 text-ink">
            {c.intro_title}
          </h2>
          <p className="text-[1.1rem] text-ink-soft">
            {c.intro_text}
          </p>
          <div className="mt-5 flex flex-col items-center gap-2">
            <a
              href={STUDIO_MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-white/70 rounded-full px-5 py-2.5 text-[0.9rem] text-ink hover:bg-white transition-colors"
            >
              <span className="text-base">📍</span>
              <span className="font-medium">{c.contact_address}</span>
              <span className="font-semibold text-hot-pink">Get Directions →</span>
            </a>
            <p className="text-[0.8rem] text-ink-soft max-w-md">🅿️ {PARKING_NOTE}</p>
          </div>
        </div>
      </section>

      {/* Gift Cards */}
      <section className="container px-4 -mt-2 mb-4 md:mb-6">
        <div className="reveal bg-gradient-to-r from-bright-lavender/40 via-white to-sky-blue-light/40 rounded-[20px] md:rounded-[28px] p-6 md:p-9 flex flex-col md:flex-row items-center justify-between gap-5 shadow-sm">
          <div className="text-center md:text-left">
            <h2 className="font-display text-[1.3rem] md:text-[1.7rem] text-ink mb-1.5">
              🎁 Looking for a gift?
            </h2>
            <p className="text-ink-soft text-[0.9rem] md:text-[1rem] max-w-lg">
              Slime Studio gift vouchers from £10 — delivered instantly by email. Perfect for birthdays, Christmas, or just because.
            </p>
          </div>
          <Link href="/gift-card" className="btn-primary flex-shrink-0">
            Buy a Gift Card
          </Link>
        </div>
      </section>

      {/* The Experience */}
      <section className="section">
        <div className="container">
          <div className="text-center mb-12 reveal">
            <h2 className="font-display text-[1.8rem] md:text-[2.8rem] mt-4 mb-3 text-ink">
              {c.how_it_works_title}
            </h2>
            <p className="text-[1.05rem] text-ink-soft max-w-[620px] mx-auto">
              {c.how_it_works_text}
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
            {[
              { img: "/images/slime_studio_slime_toppings.jpg.jpeg", title: c.how_it_works_step1_title, desc: c.how_it_works_step1_desc },
              { img: "/images/slime_mixing.jpg.jpeg", title: c.how_it_works_step2_title, desc: c.how_it_works_step2_desc },
              { img: "/images/pink_slime_action.jpg.jpeg", title: c.how_it_works_step3_title, desc: c.how_it_works_step3_desc },
              { img: "/images/purple_finished_slime.jpg.jpeg", title: c.how_it_works_step4_title, desc: c.how_it_works_step4_desc },
            ].map((step) => (
              <div
                key={step.title}
                className="reveal bg-white rounded-[16px] md:rounded-[20px] p-4 md:p-9 text-center shadow-sm hover:-translate-y-1.5 hover:shadow-lg transition-all"
              >
                <div className="relative w-[56px] h-[56px] md:w-[72px] md:h-[72px] rounded-full overflow-hidden mx-auto mb-3 md:mb-4">
                  <Image src={step.img} alt={step.title} fill sizes="72px" className="object-cover" />
                </div>
                <h3 className="font-display text-[0.9rem] md:text-[1.15rem] mb-1 md:mb-1.5">{step.title}</h3>
                <p className="text-[0.75rem] md:text-[0.9rem] text-ink-soft">{step.desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-12">
            <Link href="/booking" className="btn-primary btn-book-now">
              Book Your Slot
            </Link>
          </div>
        </div>
      </section>

      {/* Experiences */}
      <section className="section">
        <div className="container">
          <div className="text-center mb-12 reveal">
            <h2 className="font-display text-[1.8rem] md:text-[2.8rem] mt-4 mb-3 text-ink">
              Choose Your Experience
            </h2>
            <p className="text-[1.05rem] text-ink-soft max-w-[620px] mx-auto">
              Three ways to get creative — all sessions include everything you need, and you take your creations home.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 max-w-4xl mx-auto">
            {[
              {
                href: "/slime-making",
                img: "/images/slime_studio_pink_slime_experience.jpg.jpeg",
                emoji: "🫧",
                title: "Slime Making",
                desc: "Choose your texture, colour and scent, then decorate at the charm bar. £15 per person · 45 mins",
              },
              {
                href: "/squishy-making",
                img: "/images/foam_beads.jpg.jpeg",
                emoji: "🧸",
                title: "Squishy Making",
                desc: "Mix your own slime filling, add glitter and beads, and fill a squishy to take home. £15 per person · 45 mins",
              },
              {
                href: "/booking?session=combo",
                img: "/images/slime_studio_teal_slime.jpg.jpeg",
                emoji: "✨",
                title: "Slime & Squishy Combo",
                desc: "Can't decide? Make both and take them both home. £25 per person · 1 hour",
              },
            ].map((exp) => (
              <Link
                key={exp.title}
                href={exp.href}
                className="reveal group bg-white rounded-[16px] md:rounded-[20px] overflow-hidden shadow-sm hover:-translate-y-1.5 hover:shadow-lg transition-all"
              >
                <div className="relative aspect-[4/3]">
                  <Image src={exp.img} alt={exp.title} fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover" />
                </div>
                <div className="p-4 md:p-6 text-center">
                  <div className="text-[1.6rem] mb-1.5">{exp.emoji}</div>
                  <h3 className="font-display text-[1rem] md:text-[1.15rem] mb-1.5 text-ink group-hover:text-hot-pink transition-colors">{exp.title}</h3>
                  <p className="text-[0.8rem] md:text-[0.9rem] text-ink-soft leading-snug">{exp.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="section">
        <div className="container">
          <div className="text-center mb-12 reveal">
            <h2 className="font-display text-[1.8rem] md:text-[2.8rem] mt-4 max-w-3xl mx-auto text-ink">
              {c.why_choose_title}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-6 max-w-3xl mx-auto">
            {[
              { icon: "👨‍👩‍👧", title: c.why_choose_item1_title, desc: c.why_choose_item1_desc },
              { icon: "🎓", title: c.why_choose_item2_title, desc: c.why_choose_item2_desc },
              { icon: "✨", title: c.why_choose_item3_title, desc: c.why_choose_item3_desc },
            ].map((item) => (
              <div key={item.title} className="reveal bg-white rounded-[16px] md:rounded-[20px] p-5 md:p-8 shadow-sm text-center">
                <div className="text-[1.8rem] md:text-[2.5rem] mb-2 md:mb-3">{item.icon}</div>
                <h3 className="font-display text-[0.85rem] md:text-[1.05rem] mb-1.5 md:mb-2">{item.title}</h3>
                <p className="text-[0.75rem] md:text-[0.9rem] text-ink-soft">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Studio Gallery */}
      <section className="section">
        <div className="container">
          <div className="text-center mb-12 reveal">
            <h2 className="font-display text-[1.8rem] md:text-[2.8rem] mt-4 mb-3 text-ink">
              {c.gallery_title}
            </h2>
            <p className="text-[1.05rem] text-ink-soft max-w-[620px] mx-auto">
              {c.gallery_text}
            </p>
          </div>
          <LightboxGallery
            images={[
              { src: "/images/slime_studio_pink_slime_experience.jpg.jpeg", alt: "Child making pink slime at The Slime Studio" },
              { src: "/images/blue_slime_closeup.jpg.jpeg", alt: "Close-up of blue slime with sparkles" },
              { src: "/images/pink_slime_stretch.jpg.jpeg", alt: "Stretching pink slime at The Slime Studio" },
              { src: "/images/slime_studio_teal_slime.jpg.jpeg", alt: "Teal slime creation at The Slime Studio" },
              { src: "/images/purple_finished_slime.jpg.jpeg", alt: "Finished purple slime in a pot" },
              { src: "/images/slime_mixing.jpg.jpeg", alt: "Children mixing slime together at The Slime Studio" },
              { src: "/images/slime_studio_pink_slime_pot.jpg.jpeg", alt: "Pink slime in a pot with decorations" },
              { src: "/images/slime_studio_slime_toppings.jpg.jpeg", alt: "Slime toppings and add-ons at The Slime Studio" },
              { src: "/images/foam_beads.jpg.jpeg", alt: "Foam beads for slime making" },
              { src: "/images/pink_slime_action.jpg.jpeg", alt: "Hands-on pink slime making at The Slime Studio" },
              { src: "/images/studio-1.jpg", alt: "The Slime Studio studio in Holt" },
              { src: "/images/studio-2.jpg", alt: "Inside the Slime Studio in Holt" },
              { src: "/images/studio-3.jpg", alt: "The Slime Studio signage in Holt, Norfolk" },
              { src: "/images/studio-4.jpg", alt: "The Slime Studio workshop in Holt" },
            ]}
          />
        </div>
      </section>

      {/* Social proof stats */}
      {sessionsCount > 0 && (
        <section className="container px-4 -mt-2 mb-8 md:mb-12">
          <div className="reveal grid grid-cols-3 gap-3 md:gap-6 max-w-3xl mx-auto text-center">
            <div className="bg-white rounded-[16px] md:rounded-[20px] p-4 md:p-6 shadow-sm">
              <div className="font-display text-[1.4rem] md:text-[2rem] text-hot-pink">{sessionsCount}+</div>
              <div className="text-[0.7rem] md:text-[0.85rem] text-ink-soft">sessions hosted</div>
            </div>
            <div className="bg-white rounded-[16px] md:rounded-[20px] p-4 md:p-6 shadow-sm">
              <div className="font-display text-[1.4rem] md:text-[2rem] text-hot-pink">{makersCount}+</div>
              <div className="text-[0.7rem] md:text-[0.85rem] text-ink-soft">happy slime makers</div>
            </div>
            <div className="bg-white rounded-[16px] md:rounded-[20px] p-4 md:p-6 shadow-sm">
              <div className="font-display text-[1.4rem] md:text-[2rem] text-hot-pink">5.0 ★</div>
              <div className="text-[0.7rem] md:text-[0.85rem] text-ink-soft">Google rating</div>
            </div>
          </div>
        </section>
      )}

      {/* Reviews */}
      <Testimonials />

      {/* FAQ teaser */}
      {homeFaqs.length > 0 && (
        <section className="section pt-0">
          <div className="container max-w-3xl">
            <div className="text-center mb-8 reveal">
              <h2 className="font-display text-[1.8rem] md:text-[2.6rem] mt-4 mb-3 text-ink">
                Questions? Answered.
              </h2>
            </div>
            <div className="space-y-3">
              {homeFaqs.map((f) => (
                <details
                  key={f.question}
                  className="reveal bg-white rounded-2xl border border-ink/5 px-5 py-4 group"
                >
                  <summary className="font-display text-[0.95rem] text-ink cursor-pointer list-none flex items-center justify-between gap-3">
                    {f.question}
                    <span className="text-ink-soft group-open:rotate-45 transition-transform text-lg leading-none">+</span>
                  </summary>
                  <p className="text-[0.9rem] text-ink-soft leading-relaxed mt-3">{f.answer}</p>
                </details>
              ))}
            </div>
            <p className="text-center text-[0.85rem] text-ink-soft mt-6">
              <Link href="/faqs" className="text-hot-pink font-medium hover:underline">See all FAQs →</Link>
            </p>
          </div>
        </section>
      )}

      {/* Secondary CTA */}
      <section className="container my-10 md:my-20 px-4">
        <div className="reveal bg-sky-blue-light rounded-[24px] md:rounded-[32px] p-8 md:p-16 text-center shadow-lg">
          <h2 className="font-display text-[1.5rem] md:text-[2.6rem] mb-3 md:mb-3.5 text-on-accent">{c.cta_title}</h2>
          <p className="text-[0.95rem] md:text-[1.1rem] text-on-accent/70 mb-6 md:mb-8 max-w-xl mx-auto">
            {c.cta_text}
          </p>
          <div className="flex gap-4 justify-center flex-wrap">
            <Link href="/booking" className="btn-primary btn-book-now">
              Book Now
            </Link>
            <Link href="/parties" className="btn-ghost" style={{ color: "rgb(var(--c-on-accent))", borderColor: "rgb(var(--c-on-accent) / 0.35)", background: "rgb(var(--c-on-accent) / 0.08)" }}>
              Plan a Party or Trip
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
