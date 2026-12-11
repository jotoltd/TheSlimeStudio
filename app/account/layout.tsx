import type { Metadata } from "next";

// Utility/transactional pages — keep them out of the index so thin or
// duplicate content doesn't dilute the money pages.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
