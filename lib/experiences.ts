// Shared config for the dedicated experience landing pages
// (/slime-making and /squishy-making). Copy mirrors the session descriptions
// used in marketing; keep pricing in sync with lib/session-types.ts.

export type ExperienceSession = "slime" | "squishy";

export interface ExperienceFaq {
  q: string;
  a: string;
}

export interface ExperienceConfig {
  slug: string;
  session: ExperienceSession;
  name: string;
  metaTitle: string;
  metaDescription: string;
  priceLabel: string;
  durationLabel: string;
  durationMinutes: number;
  heroImage: string;
  heroAlt: string;
  intro: string;
  includes: { title: string; desc: string }[];
  gallery: { src: string; alt: string }[];
  faqs: ExperienceFaq[];
}

export const SLIME_EXPERIENCE: ExperienceConfig = {
  slug: "slime-making",
  session: "slime",
  name: "Slime Making",
  metaTitle: "Slime Making Experience in Holt, Norfolk | The Slime Studio",
  metaDescription:
    "Book a hands-on slime making experience in Holt, Norfolk. Choose your texture, colour and scent, mix it yourself and decorate at the charm bar. £15 per person, 45 minutes.",
  priceLabel: "£15",
  durationLabel: "45 minutes",
  durationMinutes: 45,
  heroImage: "/images/slime_studio_pink_slime_experience.jpg.jpeg",
  heroAlt: "Child making pink slime at The Slime Studio in Holt, Norfolk",
  intro:
    "Get creative and make your very own unique slime! Our hands-on slime making experience allows you to personalise your creation from start to finish — and your finished slime is yours to take home for even more stretchy, squishy fun.",
  includes: [
    { title: "Choose your slime texture", desc: "Pick from our range of slime bases to start your creation" },
    { title: "Choose your favourite colour", desc: "Every shade you can imagine" },
    { title: "Choose your scent", desc: "Add a fragrance to make it uniquely yours" },
    { title: "Mix it all together", desc: "Combine everything to create your slime" },
    { title: "Stretch, squish, play and make bubbles", desc: "Get stuck in — this is the fun part" },
    { title: "Decorate at the charm bar", desc: "Finish with charms from our huge selection" },
  ],
  gallery: [
    { src: "/images/slime_mixing.jpg.jpeg", alt: "Mixing colourful slime at The Slime Studio" },
    { src: "/images/slime_studio_slime_toppings.jpg.jpeg", alt: "Slime toppings and add-ins at The Slime Studio" },
    { src: "/images/pink_slime_action.jpg.jpeg", alt: "Child playing with pink slime" },
    { src: "/images/purple_finished_slime.jpg.jpeg", alt: "Finished purple slime creation" },
    { src: "/images/blue_slime_closeup.jpg.jpeg", alt: "Close-up of blue slime with sparkles" },
    { src: "/images/pink_slime_stretch.jpg.jpeg", alt: "Stretching pink slime" },
  ],
  faqs: [
    {
      q: "How long does the slime making session take?",
      a: "Sessions are booked on the hour with 45 minutes allocated. The actual experience typically takes 30–45 minutes depending on age and ability — some slime makers finish early, others stay to play with their creation.",
    },
    {
      q: "What age is slime making suitable for?",
      a: "All ages! Our team guides every slime maker through the process, so children and adults alike can join in.",
    },
    {
      q: "Do I take my slime home?",
      a: "Yes — every slime maker gets to take their finished, personalised slime home with them.",
    },
    {
      q: "Do I need to bring anything?",
      a: "No — everything you need is provided, including all the slime, colours, scents, mix-ins and charms.",
    },
    {
      q: "Can I book for a group or party?",
      a: "Yes — sessions take up to 15 slime makers per slot, and we also offer private birthday parties. See our Parties page for details.",
    },
  ],
};

export const SQUISHY_EXPERIENCE: ExperienceConfig = {
  slug: "squishy-making",
  session: "squishy",
  name: "Squishy Making",
  metaTitle: "Squishy Making Experience in Holt, Norfolk | The Slime Studio",
  metaDescription:
    "Book a hands-on squishy making experience in Holt, Norfolk. Choose your colour, mix your own slime filling and fill a squishy to take home. £15 per person, 45 minutes.",
  priceLabel: "£15",
  durationLabel: "45 minutes",
  durationMinutes: 45,
  heroImage: "/images/foam_beads.jpg.jpeg",
  heroAlt: "Squishy making add-ins at The Slime Studio in Holt, Norfolk",
  intro:
    "Get ready for a whole new kind of squishy fun! Create and personalise your very own squishy, choosing what goes inside to make it unique to you — then squish, squeeze and play.",
  includes: [
    { title: "Choose your favourite colour", desc: "Pick the colour for your squishy" },
    { title: "Mix up your own slime filling", desc: "Create the filling that goes inside" },
    { title: "Choose your add-ins", desc: "Glitter, beads and decorative extras" },
    { title: "Fill your squishy", desc: "Watch your creation come to life" },
    { title: "Squish, squeeze and play", desc: "Take your personalised squishy home" },
  ],
  gallery: [
    { src: "/images/squishy-cart.jpg", alt: "Squishy cart at The Slime Studio" },
    { src: "/images/foam_beads.jpg.jpeg", alt: "Beads and add-ins for squishy making" },
    { src: "/images/slime_studio_slime_toppings.jpg.jpeg", alt: "Slime toppings and decorations at The Slime Studio" },
    { src: "/images/slime_studio_teal_slime.jpg.jpeg", alt: "Teal slime creation at The Slime Studio" },
    { src: "/images/pink_slime_action.jpg.jpeg", alt: "Child playing with slime at The Slime Studio" },
    { src: "/images/purple_finished_slime.jpg.jpeg", alt: "Finished slime creation" },
    { src: "/images/slime_mixing.jpg.jpeg", alt: "Mixing slime at The Slime Studio" },
    { src: "/images/studio-1.jpg", alt: "The Slime Studio in Holt" },
    { src: "/images/studio-2.jpg", alt: "Inside the Slime Studio" },
    { src: "/images/studio-3.jpg", alt: "The Slime Studio signage" },
    { src: "/images/studio-4.jpg", alt: "The Slime Studio workshop" },
  ],
  faqs: [
    {
      q: "How long does the squishy making session take?",
      a: "Sessions are booked on the hour with 45 minutes allocated. The actual experience typically takes 30–45 minutes depending on age and ability.",
    },
    {
      q: "What age is squishy making suitable for?",
      a: "All ages — our team guides every participant through each step of the process.",
    },
    {
      q: "Do I take my squishy home?",
      a: "Yes — every participant gets to take their personalised squishy home with them.",
    },
    {
      q: "What goes inside a squishy?",
      a: "You choose! Mix up your own slime filling and add glitter, beads and decorative add-ins before filling your squishy.",
    },
    {
      q: "Can I do slime and squishy together?",
      a: "Yes — our Slime & Squishy combo session is £25 per person and takes a full hour, so you can make both and take them both home.",
    },
  ],
};
