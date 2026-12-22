import type { ComponentType } from "react";
import KidsBirthdayPartiesNorwich, { meta as m1 } from "./posts/kids-birthday-parties-norwich";
import ThingsToDoKidsNorfolk, { meta as m2 } from "./posts/things-to-do-with-kids-norfolk";
import SlimePartyNorfolk, { meta as m3 } from "./posts/slime-party-norfolk";
import ChristmasDaysOutNorfolk, { meta as m4 } from "./posts/christmas-days-out-norfolk";
import RainyDayNorfolk, { meta as m5 } from "./posts/rainy-day-activities-norfolk";
import SlimeVsSoftPlay, { meta as m6 } from "./posts/slime-party-vs-soft-play";
import PartyBagIdeas, { meta as m7 } from "./posts/party-bag-ideas-kids";
import DaysOutNorwich, { meta as m8 } from "./posts/days-out-with-kids-norwich";
import FreeThingsNorfolk, { meta as m9 } from "./posts/free-things-to-do-with-kids-norfolk";
import HoltGuide, { meta as m10 } from "./posts/things-to-do-in-holt-norfolk";
import SchoolHolidays, { meta as m11 } from "./posts/school-holiday-activities-norfolk";
import Toddlers, { meta as m12 } from "./posts/things-to-do-with-toddlers-norfolk";
import XmasEvents, { meta as m13 } from "./posts/norfolk-christmas-events";
import FebHalfTerm, { meta as m14 } from "./posts/february-half-term-norfolk";
import SlimeVsSquishy, { meta as m15 } from "./posts/slime-making-vs-squishy-making";

export type PostMeta = {
  slug: string;
  title: string;
  description: string;
  date: string;
  category: string;
  readTime: string;
  image: string;
};

export type Post = { meta: PostMeta; Content: ComponentType };

export const POSTS: Post[] = [
  { meta: m15, Content: SlimeVsSquishy },
  { meta: m14, Content: FebHalfTerm },
  { meta: m13, Content: XmasEvents },
  { meta: m12, Content: Toddlers },
  { meta: m11, Content: SchoolHolidays },
  { meta: m10, Content: HoltGuide },
  { meta: m9, Content: FreeThingsNorfolk },
  { meta: m8, Content: DaysOutNorwich },
  { meta: m4, Content: ChristmasDaysOutNorfolk },
  { meta: m1, Content: KidsBirthdayPartiesNorwich },
  { meta: m6, Content: SlimeVsSoftPlay },
  { meta: m3, Content: SlimePartyNorfolk },
  { meta: m5, Content: RainyDayNorfolk },
  { meta: m2, Content: ThingsToDoKidsNorfolk },
  { meta: m7, Content: PartyBagIdeas },
];

export function getPost(slug: string) {
  return POSTS.find((p) => p.meta.slug === slug);
}
