import Link from "next/link";
import type { PostMeta } from "../posts";

export const meta: PostMeta = {
  slug: "norfolk-christmas-events",
  title: "Christmas in Norfolk: Events, Lights & Family Days Out",
  description:
    "Norfolk at Christmas — light switch-ons, markets, festive days out and where to take the kids. Plus slime sessions and gift cards for the holiday season.",
  date: "2026-12-12",
  category: "Seasonal",
  readTime: "4 min read",
  image: "/images/slime_studio_teal_slime.jpg.jpeg",
};

export default function Content() {
  return (
    <>
      <p>
        Norfolk does Christmas properly — twinkling market towns, switch-on
        ceremonies, festive markets and enough indoor attractions to fill the
        whole break. Here's our guide to Christmas in Norfolk with kids, plus
        where slime fits into the festive season.
      </p>

      <h2>Holt Christmas lights</h2>
      <p>
        Holt's famous Christmas lights switch-on is one of North Norfolk's
        biggest events — the whole town gets dressed up, there's usually a
        parade and activities for kids, and it's free to watch. We're in the
        middle of it all, so if you're in Holt for the lights, a slime session
        makes the perfect daytime companion.
      </p>

      <h2>Christmas markets &amp; fairs</h2>
      <p>
        Every town does a festive market — Holt, Fakenham, North Walsham,
        Norwich's medieval Christmas market. They're the easiest free days out
        of the season: mulled anything, crafts, food stalls, and usually
        Santa or a grotto for younger kids. Check dates locally as they vary
        year to year.
      </p>

      <h2>Festive days out that work</h2>
      <p>
        The coast in December is atmospheric — Cromer pier, Sheringham beach,
        Wells-next-the-Sea lifeboat station. Norfolk's Christmas lights
        trails and garden events are worth checking too. For full details,
        see our dedicated{" "}
        <Link href="/blog/christmas-days-out-norfolk">Christmas days out in
        Norfolk guide</Link>.
      </p>

      <h2>Slime sessions through the holidays</h2>
      <p>
        December is our busiest month — themed Christmas slime sessions,
        holiday events and last-minute party bookings all spike. Our{" "}
        <Link href="/booking">slime sessions</Link> run throughout the
        holidays, indoors and weatherproof, which makes them the reliable
        option when everything else is booked. Book early — December weekends
        go fast.
      </p>

      <h2>Gift cards for Christmas</h2>
      <p>
        Can't decide what to get the slime-mad kid in your life? Our{" "}
        <Link href="/gift-card">gift cards</Link> are the answer — they never
        expire (or check our current policy), can be used on sessions, shop
        purchases or parties, and you can buy multiple cards in one go for
        different recipients. Perfect for grandparents, godparents and
        secret-Santa-style gifting.
      </p>

      <h2>School holiday slime events</h2>
      <p>
        We run special holiday sessions through Christmas — themed slimes,
        extra toppings, sometimes Santa himself. Keep an eye on{" "}
        <Link href="/events">what's on</Link> and{" "}
        <Link href="/subscribe">join the mailing list</Link> for first dibs on
        holiday dates, because they always sell out.
      </p>

      <h2>Planning a visit?</h2>
      <p>
        The Slime Studio is at Unit 3, The Barn, Market Place, Holt, NR25 6BW — right
        in the middle of the Christmas action. Whether you're here for the
        lights, the markets or just a rainy-day slime session,{" "}
        <Link href="/booking">book ahead</Link> and we'll see you under the
        fairy lights.
      </p>
    </>
  );
}
