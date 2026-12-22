import Link from "next/link";
import type { PostMeta } from "../posts";

export const meta: PostMeta = {
  slug: "slime-making-vs-squishy-making",
  title: "Slime Making vs Squishy Making: Which Should You Book?",
  description:
    "Can't decide between slime and squishy? An honest comparison of both hands-on experiences at The Slime Studio in Holt — what's involved, who they're for, and when the £25 combo makes sense.",
  date: "2026-12-22",
  category: "Experiences",
  readTime: "4 min read",
  image: "/images/foam_beads.jpg.jpeg",
};

export default function Content() {
  return (
    <>
      <p>
        The Slime Studio now offers two creative experiences —{" "}
        <Link href="/slime-making">slime making</Link> and{" "}
        <Link href="/squishy-making">squishy making</Link> — plus a combo for
        anyone who can't choose. Both are £15 per person and last 45 minutes,
        so the real question isn't price or time. It's what your kid (or you)
        actually wants to make.
      </p>

      <h2>What slime making involves</h2>
      <p>
        The classic. You pick a texture, a colour and a scent, mix it all
        together yourself, then stretch, squish, play and make bubbles before
        decorating at the charm bar. It's the messiest, most tactile option —
        and the one kids tend to get most absorbed in. Great for sensory
        seekers, bubble-blowers and anyone who loves the stretch.
      </p>

      <h2>What squishy making involves</h2>
      <p>
        The newer kid on the block. You choose a colour, mix up your own slime
        filling, add glitter, beads and decorative extras, then fill a squishy
        and take it home. It's more of a craft-and-fill process than slime
        making — less open-ended play during the session, but you end up with
        a finished toy rather than a tub of slime. Perfect for kids who love
        collecting squishies or want something to show off afterwards.
      </p>

      <h2>Who each one suits</h2>
      <p>
        <strong>Pick slime making if:</strong> your child loves textures,
        enjoys process over product, is happy getting messy, or is the type to
        spend the whole session experimenting with bubble ratios.
      </p>
      <p>
        <strong>Pick squishy making if:</strong> they already collect squishies,
        prefer a guided craft with a clear end result, or love the idea of
        choosing exactly what goes inside.
      </p>
      <p>
        Honestly? Both work for almost every age — our team guides everyone
        through each step, and mixed groups (siblings, cousins, party guests)
        often split naturally: one makes slime, one makes a squishy, and
        everyone plays together afterwards.
      </p>

      <h2>When the combo makes sense</h2>
      <p>
        The <strong>Slime &amp; Squishy combo</strong> is £25 per person for a
        full hour — you make both and take both home. It costs £10 more than a
        single session but works out cheaper than booking two separate
        sessions (£30). Worth it if your child genuinely can't decide, if
        you're buying for a squishy-collector <em>and</em> a slime-lover, or if
        you just want the full creative works.
      </p>

      <h2>The honest verdict</h2>
      <p>
        There's no wrong answer — it's the same studio, the same friendly team,
        the same "take it home" payoff. Slime for the sensory experience,
        squishy for the finished toy, combo if you're feeling generous (or
        indecisive). Sessions run on the hour at The Slime Studio in Holt, and
        walk-ins are welcome subject to availability.
      </p>
      <p>
        Ready to book?{" "}
        <Link href="/booking?session=slime">Slime Making</Link>,{" "}
        <Link href="/booking?session=squishy">Squishy Making</Link> or{" "}
        <Link href="/booking?session=combo">the combo</Link> — or browse{" "}
        <Link href="/faqs">FAQs</Link> first if you've got questions.
      </p>
    </>
  );
}
