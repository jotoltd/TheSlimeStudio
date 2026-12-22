import type { Metadata } from "next";
import ExperiencePage from "@/components/ExperiencePage";
import { SLIME_EXPERIENCE } from "@/lib/experiences";

export const metadata: Metadata = {
  title: SLIME_EXPERIENCE.metaTitle,
  description: SLIME_EXPERIENCE.metaDescription,
  alternates: { canonical: "https://theslimestudio.co.uk/slime-making" },
  openGraph: {
    title: SLIME_EXPERIENCE.metaTitle,
    description: SLIME_EXPERIENCE.metaDescription,
    url: "https://theslimestudio.co.uk/slime-making",
    type: "website",
  },
};

export default function SlimeMakingPage() {
  return <ExperiencePage exp={SLIME_EXPERIENCE} />;
}
