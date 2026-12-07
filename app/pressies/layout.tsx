import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Unwrap a Pressie — Win Prizes at The Slime Studio",
  description:
    "Pick a Christmas present and unwrap it — you might win a discount on slime sessions, parties or shop orders at The Slime Studio in Holt, Norfolk.",
  alternates: { canonical: "https://theslimestudio.co.uk/pressies" },
  openGraph: {
    title: "Unwrap a Pressie — The Slime Studio",
    description: "Pick a present, unwrap it, maybe win a prize. One unwrap per day.",
    url: "https://theslimestudio.co.uk/pressies",
  },
};

export default function PressiesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
