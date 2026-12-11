import Link from "next/link";
import type { PostMeta } from "../posts";

export const meta: PostMeta = {
  slug: "school-holiday-activities-norfolk",
  title: "School Holiday Activities in Norfolk: What to Do With the Kids",
  description:
    "Half term and holidays sorted — indoor and outdoor ideas across Norfolk, plus why booking a slime session early is the smartest move of the break.",
  date: "2026-12-10",
  category: "Days Out",
  readTime: "5 min read",
  image: "/images/slime_studio_pink_slime_experience.jpg.jpeg",
};

export default function Content() {
  return (
    <>
      <p>
        School holidays are the hardest six weeks of the year for Norfolk
        parents — the weather's unreliable, the good days out book out fast,
        and "what do we do today?" becomes a daily negotiation. Here's our
        honest guide to school holiday activities in Norfolk, plus the one
        booking you should make before the break starts.
      </p>

      <h2>Book a slime session before the holidays</h2>
      <p>
        Our <Link href="/booking">slime-making sessions</Link> are the
        definition of a school holiday activity — indoors, fully hands-on, and
        every child leaves with their own pot of slime they actually made.
        £15 per slime maker, all ages, and we run special themed sessions
        through the holidays. The catch? They book out — weekends and half
        terms go fast, so sort yours early. Check{" "}
        <Link href="/events">what's on</Link> for holiday-specific dates.
      </p>

      <h2>The North Norfolk coast</h2>
      <p>
        Cromer, Sheringham, Wells-next-the-Sea — the coast is the obvious
        school holiday move. Summer means beaches and pier rides; autumn and
        winter mean empty sands, dramatic walks and seal-spotting at Blakeney
        Point. Whatever the season, pack a flask and a sense of adventure.
      </p>

      <h2>Norfolk Broads</h2>
      <p>
        Wroxham and the Broads are a classic family day — boat trips, riverside
        walks, ice cream on the quay. It's about 40 minutes from us and works
        best on a dry day, but even grey skies make for atmospheric boat
        rides. There are play areas and family-friendly pubs along the water.
      </p>

      <h2>Norwich for a city day</h2>
      <p>
        The castle, Plantation Gardens playground (one of the best in the
        country), Chantry Place shopping and the Riverside for lunch. Norwich
        does a school holiday better than anywhere else in the county — and
        it's an easy add-on to a studio session since we're only 40 minutes
        away.
      </p>

      <h2>Rainy day insurance</h2>
      <p>
        Every Norfolk holiday needs a wet-weather plan. Museums (Norwich
        Castle Museum, the Forum), indoor play areas, cinemas, and of course
        slime — ours doesn't care what the sky's doing. For more ideas, see
        our <Link href="/blog/rainy-day-activities-norfolk">rainy day
        activities guide</Link>.
      </p>

      <h2>Christmas holidays specifically</h2>
      <p>
        December holidays are peak slime season — themed sessions, holiday
        events and gift card sales all spike. If you're looking for things to
        do in the festive period, we've got a dedicated{" "}
        <Link href="/blog/christmas-days-out-norfolk">Christmas days out in
        Norfolk guide</Link>, and gift cards make easy pressies if you're
        booked up.
      </p>

      <h2>Planning a visit?</h2>
      <p>
        The Slime Studio is at Unit 3, The Barn, Market Place, Holt, NR25 6BW. School
        holidays fill fast —{" "}
        <Link href="/booking">book your session now</Link>,{" "}
        <Link href="/subscribe">join the mailing list</Link> for holiday event
        news, or <Link href="/parties">enquire about a party</Link> if you've
        got a birthday in the break.
      </p>
    </>
  );
}
