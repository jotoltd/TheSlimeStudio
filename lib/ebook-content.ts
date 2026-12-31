// Editable content blocks for the /ebook sales page. Stored as JSON strings
// in site_content (keys below) so everything is admin-editable without a
// deploy. "{price}" inside any string is replaced with the live price at
// render time.

export type EbookPerk = { icon: string; title: string; desc: string };
export type EbookStep = { icon: string; title: string; desc: string };
export type EbookCompareRow = { label: string; ebook: string; session: string };
export type EbookFaq = { q: string; a: string };
export type EbookPhoto = { src: string; alt: string; cls: string };

export type EbookContent = {
  perks: EbookPerk[];
  steps: EbookStep[];
  compare: EbookCompareRow[];
  faqs: EbookFaq[];
  photos: EbookPhoto[];
};

export const EBOOK_PERKS_KEY = "ebook_perks";
export const EBOOK_STEPS_KEY = "ebook_steps";
export const EBOOK_COMPARE_KEY = "ebook_compare";
export const EBOOK_FAQS_KEY = "ebook_faqs";
export const EBOOK_PHOTOS_KEY = "ebook_photos";
export const EBOOK_CONTENT_KEYS = [
  EBOOK_PERKS_KEY,
  EBOOK_STEPS_KEY,
  EBOOK_COMPARE_KEY,
  EBOOK_FAQS_KEY,
  EBOOK_PHOTOS_KEY,
] as const;

export const EBOOK_CONTENT_DEFAULTS: EbookContent = {
  perks: [
    { icon: "🧪", title: "Recipes that actually work", desc: "Tested slime recipes from the studio — Original, Butter, Cloud Whip and Clear." },
    { icon: "🛒", title: "Full ingredients list", desc: "Every ingredient listed with brand recommendations — no guessing, no failed batches." },
    { icon: "📖", title: "Step-by-step instructions", desc: "Follow along page by page, exactly like we do it at the studio." },
    { icon: "🔧", title: "Troubleshooting guide", desc: "Too sticky? Too runny? Fixes for every common slime problem." },
    { icon: "✨", title: "Pro studio tips", desc: "The little tricks that make slime look (and feel) professional." },
    { icon: "📄", title: "Keep it forever", desc: "16-page PDF — download once, make slime for years to come." },
  ],
  steps: [
    { icon: "💳", title: "Buy the guide", desc: "One payment of {price} — no subscription, no catches." },
    { icon: "📩", title: "Check your email", desc: "The PDF lands in your inbox instantly — attached, plus a backup link." },
    { icon: "🫧", title: "Make slime tonight", desc: "Follow the recipes step-by-step and take your first batch home." },
  ],
  compare: [
    { label: "Price", ebook: "{price} once", session: "£15 per person" },
    { label: "Time needed", ebook: "An evening at home", session: "45 mins at the studio" },
    { label: "Make unlimited batches", ebook: "Yes — forever", session: "One batch per visit" },
    { label: "Learn at your own pace", ebook: "Yes", session: "Guided by our team" },
    { label: "Mess & clean-up", ebook: "Your kitchen, your rules", session: "We handle it all" },
    { label: "Take slime home", ebook: "Every batch you make", session: "One creation per person" },
  ],
  faqs: [
    { q: "How do I get the eBook after paying?", a: "Instantly. The PDF is attached to your confirmation email — plus a backup download link valid for 7 days. Check spam if it doesn't arrive within a few minutes." },
    { q: "What format is it?", a: "A 16-page PDF you can read on any phone, tablet or computer — and print out for the kitchen wall if you like." },
    { q: "Is it suitable for kids?", a: "The recipes are designed to be made together with adult supervision. Slime contains small-part ingredients, so under-3s shouldn't handle it — same rule as our studio sessions." },
    { q: "Can I get a refund?", a: "Because it's an instant digital download, purchases are non-refundable — but if anything goes wrong with your download, email us and we'll sort it out straight away." },
    { q: "Can I buy it as a gift?", a: "Yes! Just buy it with your own email and forward the confirmation email — or pair it with a Slime Studio gift card for the full experience." },
  ],
  photos: [
    { src: "/images/pink_slime_action.jpg.jpeg", alt: "Hands pulling pink slime apart", cls: "md:col-span-2 md:row-span-2 aspect-[4/3] md:aspect-auto" },
    { src: "/images/blue_slime_closeup.jpg.jpeg", alt: "Close-up of blue slime", cls: "aspect-square" },
    { src: "/images/purple_finished_slime.jpg.jpeg", alt: "Finished purple slime swirl", cls: "aspect-square" },
    { src: "/images/foam_beads.jpg.jpeg", alt: "Slime filled with foam beads", cls: "aspect-square" },
    { src: "/images/slime_studio_teal_slime.jpg.jpeg", alt: "Teal slime at the studio", cls: "aspect-square hidden md:block" },
  ],
};

// Parse a site_content JSON array, falling back to defaults on missing or
// malformed data — the sales page must never break because of bad JSON.
export function parseEbookArray<T>(raw: string | undefined, fallback: T[]): T[] {
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) && v.length > 0 ? (v as T[]) : fallback;
  } catch {
    return fallback;
  }
}
