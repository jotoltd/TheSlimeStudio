"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Slim sticky bar that appears once the visitor scrolls past the hero —
// keeps the Book CTA reachable on long mobile pages. Hidden on the
// booking and gift-card flows themselves (they already end in a CTA) and
// on admin/dashboard routes.
const HIDDEN_PREFIXES = ["/admin", "/api", "/dashboard", "/booking", "/gift-card", "/ebook", "/account", "/events"];
const SHOW_AFTER_PX = 500;

export default function MobileBookBar() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  const hidden = HIDDEN_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (hidden) {
      setVisible(false);
      return;
    }
    const onScroll = () => setVisible(window.scrollY > SHOW_AFTER_PX);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [hidden]);

  if (hidden) return null;

  return (
    <>
      {/* Spacer keeps the footer reachable above the fixed bar — sits after
          page content (rendered last in MaintenanceGate) and matches the
          bar's height incl. the iOS home-indicator inset. */}
      <div
        className="md:hidden transition-all duration-300"
        style={{ height: visible ? "calc(72px + env(safe-area-inset-bottom))" : "0px" }}
        aria-hidden="true"
      />
      <div
        className={`md:hidden fixed inset-x-0 bottom-0 z-[900] transition-transform duration-300 ${
          visible ? "translate-y-0" : "translate-y-full"
        }`}
        aria-hidden={!visible}
      >
        <div className="bg-white/90 backdrop-blur-md border-t border-ink/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex gap-3 shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
          <Link
            href="/gift-card"
            tabIndex={visible ? 0 : -1}
            className="flex-1 py-3 rounded-full border-2 border-ink/15 text-ink text-sm font-semibold text-center hover:bg-ink/5 transition-colors"
          >
            Gift Cards
          </Link>
          <Link
            href="/booking"
            tabIndex={visible ? 0 : -1}
            className="flex-[2] py-3 rounded-full bg-hot-pink text-on-accent text-sm font-bold text-center hover:opacity-90 transition-opacity"
          >
            Book a Session
          </Link>
        </div>
      </div>

      {/* Desktop: floating pill, bottom-right, once scrolled past the hero */}
      <Link
        href="/booking"
        tabIndex={visible ? 0 : -1}
        aria-hidden={!visible}
        className={`hidden md:inline-flex fixed bottom-6 right-6 z-[900] items-center gap-2 rounded-full bg-hot-pink px-6 py-3.5 text-on-accent text-sm font-bold shadow-[0_10px_30px_rgba(0,0,0,0.2)] hover:opacity-90 transition-all duration-300 ${
          visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0 pointer-events-none"
        }`}
      >
        🫧 Book a Session
      </Link>
    </>
  );
}
