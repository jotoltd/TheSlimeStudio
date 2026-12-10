"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { supabase, type SiteSettings, type SiteTheme } from "@/lib/supabase";
import HalloweenDecor from "@/components/HalloweenDecor";
import XmasDecor, { XmasHolly } from "@/components/XmasDecor";
import Fireworks from "@/components/Fireworks";
import MobileBookBar from "@/components/MobileBookBar";
import SpinWheel from "@/components/SpinWheel";

const SEASONAL: SiteTheme[] = ["halloween", "lab", "mono", "xmas"];

function useCountdown(target: Date) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    function tick() {
      const diff = Math.max(0, target.getTime() - Date.now());
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / (1000 * 60)) % 60),
        seconds: Math.floor((diff / 1000) % 60),
      });
    }
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [target]);

  return timeLeft;
}

export default function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [, setChecked] = useState(false);
  const [inMaintenance, setInMaintenance] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [theme, setTheme] = useState<SiteTheme>("default");
  const [launchDate, setLaunchDate] = useState(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  const countdown = useCountdown(launchDate);
  const isPublicRoute = !pathname.startsWith("/admin") && !pathname.startsWith("/api") && !pathname.startsWith("/dashboard");
  const spooky = theme === "halloween" && isPublicRoute;
  const festive = theme === "xmas" && isPublicRoute;

  useEffect(() => {
    if (!isPublicRoute) {
      delete document.documentElement.dataset.theme;
      setChecked(true);
      return;
    }

    // Re-apply the last known theme instantly, then confirm from the DB —
    // avoids a flash of the default theme on repeat visits. localStorage can
    // throw when storage is disabled, so keep it behind try/catch.
    try {
      const cached = localStorage.getItem("siteTheme");
      const cachedEnd = localStorage.getItem("siteThemeEnd");
      if (cached === "default" || SEASONAL.includes(cached as SiteTheme)) {
        const expired = cached !== "default" && cachedEnd && new Date(cachedEnd).getTime() < Date.now();
        const t = expired ? "default" : (cached as SiteTheme);
        document.documentElement.dataset.theme = t;
        setTheme(t);
      }
    } catch {}

    // The head script already fired this fetch pre-hydration (see layout.tsx)
    // so the theme/maintenance answer arrives ~2s sooner on cold loads.
    const early = (window as { __siteSettings?: Promise<SiteSettings | null> }).__siteSettings;
    const settingsPromise = early ?? supabase.from("site_settings").select("*").eq("id", 1).single().then(({ data }) => data as SiteSettings | null);
    settingsPromise.then(async (data) => {
      let session = null;
      if (data?.maintenance_mode) {
        const response = await fetch("/api/session");
        session = response.ok ? await response.json() : null;
      }
      if (data) {
        const s = data as SiteSettings;
        setInMaintenance(s.maintenance_mode);
        // Guard against an invalid launch_date — Invalid Date makes the
        // countdown NaN forever.
        const parsedLaunch = new Date(s.launch_date);
        if (!isNaN(parsedLaunch.getTime())) setLaunchDate(parsedLaunch);
        // ?theme=halloween|lab|default previews a theme without saving it
        const preview = new URLSearchParams(window.location.search).get("theme") as SiteTheme | null;
        // A scheduled theme auto-reverts to default once theme_end_date passes —
        // no write needed, the effective theme is computed on every load.
        const scheduledExpired =
          s.theme && s.theme !== "default" && s.theme_end_date &&
          new Date(s.theme_end_date).getTime() < Date.now();
        const t: SiteTheme =
          preview === "default" || (preview && SEASONAL.includes(preview))
            ? preview
            : s.theme && SEASONAL.includes(s.theme) && !scheduledExpired ? s.theme : "default";
        setTheme(t);
        document.documentElement.dataset.theme = t;
        try {
          if (!preview) {
            localStorage.setItem("siteTheme", t);
            if (s.theme_end_date) localStorage.setItem("siteThemeEnd", s.theme_end_date);
            else localStorage.removeItem("siteThemeEnd");
          }
        } catch {}
      }
      setIsAdmin(!!session?.authenticated);
      setChecked(true);
    });
  }, [pathname, isPublicRoute]);

  // Children render optimistically (including during SSR) — gating first
  // paint on a client-side Supabase check was sending "Loading..." as the
  // entire HTML, which pushed LCP out by seconds on mobile. If maintenance
  // mode is on, the page swaps to the maintenance screen as soon as the
  // settings check returns.
  if (!inMaintenance) {
    return (
      <>
        {spooky && <HalloweenDecor />}
        {festive && <XmasDecor />}
        {festive && <XmasHolly />}
        {isPublicRoute && <Fireworks />}
        {isPublicRoute && <MobileBookBar />}
        {isPublicRoute && <SpinWheel />}
        {children}
      </>
    );
  }

  if (isAdmin) {
    return (
      <>
        <div className="bg-red-400 text-white text-center text-[0.8rem] py-2 px-4 sticky top-0 z-[2000]">
          🔧 Maintenance mode is ON for visitors — you&apos;re viewing the live site as admin.{" "}
          <a href="/dashboard" className="underline font-medium">Go to dashboard</a>
        </div>
        {spooky && <HalloweenDecor />}
        {festive && <XmasDecor />}
        {festive && <XmasHolly />}
        {isPublicRoute && <Fireworks />}
        {isPublicRoute && <MobileBookBar />}
        {isPublicRoute && <SpinWheel />}
        {children}
      </>
    );
  }

  return (
    <div className="min-h-screen grid place-items-center p-6 text-center hero-gradient">
      {spooky && <HalloweenDecor />}
      {festive && <XmasDecor />}
      {festive && <XmasHolly />}
      <div className="max-w-2xl mx-auto">
        <div className="text-5xl mb-6">🫧✨🫧</div>
        <Image
          src="/images/header_logo.png"
          alt="The Slime Studio"
          width={260}
          height={81}
          className="h-14 w-auto mx-auto mb-5 rounded-xl bg-white px-4 py-2"
        />
        <h1 className="font-display text-[2.4rem] md:text-[3.4rem] leading-[1.1] mb-4 text-ink">
          We&apos;ll Be Back Soon!
        </h1>
        <p className="text-[1.1rem] text-ink/75 mb-10 max-w-[480px] mx-auto">
          We&apos;re sprucing up the studio and adding something extra slimy. Check back soon!
        </p>

        <div className="flex gap-3 md:gap-5 justify-center mb-10">
          {[
            { label: "Days", value: countdown.days },
            { label: "Hours", value: countdown.hours },
            { label: "Minutes", value: countdown.minutes },
            { label: "Seconds", value: countdown.seconds },
          ].map((u) => (
            <div key={u.label} className="bg-white/60 backdrop-blur-sm rounded-2xl px-4 py-5 md:px-7 md:py-6 min-w-[80px] md:min-w-[100px]">
              <div className="font-display text-[1.8rem] md:text-[2.4rem] text-ink leading-none">
                {String(u.value).padStart(2, "0")}
              </div>
              <div className="text-[0.7rem] md:text-[0.8rem] text-ink/60 uppercase tracking-wider mt-2">{u.label}</div>
            </div>
          ))}
        </div>

        <div className="inline-block bg-white/50 backdrop-blur-sm rounded-full px-6 py-3 text-[0.9rem] text-ink/80">
          ✨ Something slimy is on the way ✨
        </div>

        <div className="mt-10">
          <a href="/admin" className="text-[0.8rem] text-ink/40 hover:text-ink/70 transition-colors">Admin Login</a>
        </div>
      </div>
    </div>
  );
}
