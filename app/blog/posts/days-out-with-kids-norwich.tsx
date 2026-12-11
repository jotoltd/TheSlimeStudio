import Link from "next/link";
import type { PostMeta } from "../posts";

export const meta: PostMeta = {
  slug: "days-out-with-kids-norwich",
  title: "Days Out With Kids in Norwich: A Local's Guide",
  description:
    "Norwich with children? Castle, playgrounds, museums and rainy-day saviours — plus why a slime session in nearby Holt makes the perfect half-day add-on.",
  date: "2026-12-07",
  category: "Days Out",
  readTime: "5 min read",
  image: "/images/pink_slime_action.jpg.jpeg",
};

export default function Content() {
  return (
    <>
      <p>
        Norwich is the obvious choice for a bigger days out with kids in
        Norfolk — it's the county's only city, it's packed with things to do,
        and it's only about 40 minutes from our studio in Holt. Whether you're
        a Norwich family looking for fresh ideas or driving in from elsewhere,
        here's our honest guide.
      </p>

      <h2>Norwich Castle &amp; the keep</h2>
      <p>
        The castle keep has been refurbished into a proper family attraction —
        hands-on exhibits, animal handling and views over the city from the
        battlements. It's one of those days out that works for a huge age
        range, which is rare. The castle gardens are free to wander even if
        you skip the paid entry.
      </p>

      <h2>The Plantation Playground</h2>
      <p>
        If you've got a child under about 10, the playground at Plantation
        Gardens is genuinely one of the best in the country — huge, themed,
        and free. Pair it with a wander through the gardens and you've got a
        full morning sorted without spending a penny.
      </p>

      <h2>Chantry Place &amp; the Riverside</h2>
      <p>
        For rainy days, Chantry Place has the usual high-street anchors plus
        independent shops, and the Riverside strip (Norwich Playhouse, cinema,
        restaurants, bowling) is the city's entertainment hub. Book a slime
        session with us on the way home and you've got entertainment sorted for
        the whole weekend.
      </p>

      <h2>Museums and rainy-day insurance</h2>
      <p>
        Norwich Castle Museum, the Forum and Strangers' Hall all work well
        when the weather turns — and Norfolk's weather turns often. If you're
        coming from the city anyway, our{" "}
        <Link href="/booking">slime-making sessions in Holt</Link> are fully
        indoors, so rain never cancels the plan.
      </p>

      <h2>The train station trick</h2>
      <p>
        If you're driving, park at Norwich station and explore the city on foot
        — it's compact enough that you barely need the car once you're there.
        Coming from Holt? The North Norfolk Railway connects us to the wider
        network at Sheringham, or it's an easy 40-minute drive via the A47.
      </p>

      <h2>Make a day of it: Norwich + slime</h2>
      <p>
        Our favourite Norwich-area day out: morning in the city (castle,
        playground or shops), lunch somewhere nice, then a{" "}
        <Link href="/booking">slime session at the studio</Link> in the
        afternoon — every child leaves with their own pot of slime they made
        themselves. Sessions are £15 per slime maker and run throughout the
        week.
      </p>

      <h2>Planning a visit?</h2>
      <p>
        The Slime Studio is at Unit 3, The Barn, Market Place, Holt, NR25 6BW — about
        40 minutes from Norwich. Book ahead at weekends and in school
        holidays. <Link href="/booking">Book a session</Link>,{" "}
        <Link href="/parties">enquire about a party</Link> or{" "}
        <Link href="/events">see what's on</Link>.
      </p>
    </>
  );
}
