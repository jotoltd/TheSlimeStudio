import type { Metadata } from "next";
import ExperiencePage from "@/components/ExperiencePage";
import { SQUISHY_EXPERIENCE } from "@/lib/experiences";

export const metadata: Metadata = {
  title: SQUISHY_EXPERIENCE.metaTitle,
  description: SQUISHY_EXPERIENCE.metaDescription,
  alternates: { canonical: "https://theslimestudio.co.uk/squishy-making" },
  openGraph: {
    title: SQUISHY_EXPERIENCE.metaTitle,
    description: SQUISHY_EXPERIENCE.metaDescription,
    url: "https://theslimestudio.co.uk/squishy-making",
    type: "website",
  },
};

export default function SquishyMakingPage() {
  return <ExperiencePage exp={SQUISHY_EXPERIENCE} />;
}
