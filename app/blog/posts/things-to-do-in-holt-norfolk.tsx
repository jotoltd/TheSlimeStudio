import Link from "next/link";
import type { PostMeta } from "../posts";

export const meta: PostMeta = {
  slug: "things-to-do-in-holt-norfolk",
  title: "Things to Do in Holt, Norfolk: A Local's Guide",
  description:
    "Holt is Norfolk's best-kept secret — Georgian streets, country park, independent shops and a steam railway. Here's what to do in Holt with kids.",
  date: "2026-12-09",
  category: "Days Out",
  readTime: "4 min read",
  image: "/images/slime_mixing.jpg.jpeg",
};

export default function Content() {
  return (
    <>
      <p>
        Most people drive straight through Holt on the way to the coast. They
        shouldn't — this Georgian market town is one of Norfolk's best days
        out, and it's where our slime studio is based. Here's what to do in
        Holt with kids, from a very biased local.
      </p>

      <h2>Holt Country Park</h2>
      <p>
        Woodland walks, a brilliant adventure playground and open space to run
        wild — free entry and five minutes from the studio. This is the
        default Holt day out for a reason: it's free, it's easy, and it works
        for every age. Do the playground first while energy is high, then the
        woodland trail to burn off the rest.
      </p>

      <h2>The town centre</h2>
      <p>
        Holt's main street is packed with independent shops, proper bakeries
        and cafés — it's the kind of town centre that high streets elsewhere
        killed. Bakers &amp; Larners is the famous one (the "Harrods of
        Norfolk" food hall), but the smaller shops and galleries are the real
        charm. Half-term markets and craft fairs pop up regularly — worth
        checking before you visit.
      </p>

      <h2>Make slime at The Slime Studio</h2>
      <p>
        We're at Unit 3, The Barn, Market Place — a two-minute walk from the town
        centre. A <Link href="/booking">slime-making session</Link> is £15 per
        slime maker, suits all ages, and every child goes home with their own
        pot they made themselves. It's the perfect indoor option when the
        weather turns, and pairs beautifully with a Holt Country Park walk or
        a wander through town.
      </p>

      <h2>The Poppy Line &amp; the coast</h2>
      <p>
        Holt station is on the North Norfolk Railway — steam trains to
        Sheringham through some of the prettiest countryside in the county.
        And the coast is minutes away: Cromer pier and beach (10 minutes),
        Sheringham (15), Wells-next-the-Sea and its lifeboat station (20).
        Blakeney Point for seal-spotting is about half an hour.
      </p>

      <h2>Food and finish</h2>
      <p>
        Holt has more good independent cafés and restaurants than its size
        suggests — from bacon sandwiches to proper dinners. Finish with ice
        cream from one of the town's shops, or time your visit with the
        famous Holt Christmas lights switch-on if you're here in November or
        December.
      </p>

      <h2>Planning a visit?</h2>
      <p>
        We're open throughout the week —{" "}
        <Link href="/booking">book a slime session</Link>,{" "}
        <Link href="/parties">enquire about a party</Link> or{" "}
        <Link href="/contact">get in touch</Link>. Parking in town is easy and
        we're a short walk from everything.
      </p>
    </>
  );
}
