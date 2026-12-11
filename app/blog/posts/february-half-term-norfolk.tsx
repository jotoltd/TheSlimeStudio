import Link from "next/link";
import type { PostMeta } from "../posts";

export const meta: PostMeta = {
  slug: "february-half-term-activities-norfolk",
  title: "February Half Term Activities in Norfolk: A Mum-Tested Plan",
  description:
    "February half term in Norfolk — it's still cold and dark, so here's what actually works for keeping kids entertained, from slime-making in Holt to days out further afield.",
  date: "2026-12-11",
  category: "School Holidays",
  readTime: "5 min read",
  image: "/images/slime_studio_teal_slime.jpg.jpeg",
};

export default function Content() {
  return (
    <>
      <p>
        February half term always sneaks up on you. The Christmas decorations
        are down, the weather's still properly wintery, and the kids have been
        cooped up for weeks. Here's a Norfolk half term plan that actually
        works — mix of indoor rescue missions and the occasional brave
        outdoor trip.
      </p>

      <h2>Start with slime — The Slime Studio, Holt</h2>
      <p>
        If you're only doing one thing this half term, make it this. A{" "}
        <Link href="/booking">slime-making session</Link> is a full hour of
        hands-on fun: kids pick their colours, scents and charms, mix their own
        batch and take it home. It's indoors, it's mess-contained, and it's
        the kind of activity that fills a whole morning once you factor in
        parking, coffee and the inevitable trip to the shop for more pots.
        £15 per slime maker, open weekends, and book ahead — half term
        weekends go fast.
      </p>

      <h2>Pair it with Holt itself</h2>
      <p>
        We're a two-minute walk from Holt's independent shops and cafés. Baker
        &amp; Larners food hall is the obvious lunch stop, but the town's
        galleries and little shops are worth a wander on their own. Rain or
        shine, Holt works as a half term day base.
      </p>

      <h2>Indoor days further afield</h2>
      <p>
        <strong>Banham Zoo</strong> (near Wymondham) is the county's best
        indoor-ish day out — plenty under cover if the weather turns, and the
        play areas burn energy regardless. About 50 minutes from Holt.
      </p>
      <p>
        <strong>BeWILDerwood</strong> is another Wymondham-area option with a
        strong indoor play barn — good for younger children especially.
      </p>
      <p>
        <strong>Norwich</strong> is always the fallback: the Castle Museum,
        the Forum, and the city centre's shops and cafés can fill most of a
        day. It's about 40 minutes from the studio.
      </p>

      <h2>If the sun dares to show</h2>
      <p>
        Wells-next-the-Sea and Cromer are both within half an hour and make a
        decent bracing walk — wrap up warm, do the pier, get a hot chocolate.
        Just check the forecast first; February Norfolk weather is a gamble.
      </p>

      <h2>Don't leave it too late</h2>
      <p>
        Half term is one of the busiest weekends of the year for kids'
        activities — studio slots, zoo tickets and soft play sessions all book
        up. If you want a slime session, grab a{" "}
        <Link href="/booking">slot online</Link> now rather than on the day.
        Planning a birthday while you're at it?{" "}
        <Link href="/parties">Slime Studio parties</Link> are available at
        weekends and include everything from balloons to a birthday banner.
      </p>

      <p>
        And if Great Gran or Aunty Sam still needs a present, a{" "}
        <Link href="/gift-card">Slime Studio gift card</Link> from £10 is
        delivered instantly by email — the gift that doesn't end up unused at
        the back of a cupboard.
      </p>
    </>
  );
}
