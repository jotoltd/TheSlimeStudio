"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import SocialLinks from "@/components/SocialLinks";
import { supabase, STUDIO_MAPS_URL } from "@/lib/supabase";
import { useContent } from "@/lib/useContent";

export default function Footer() {
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true);
  const [shopLive, setShopLive] = useState(false);
  const [eventsOn, setEventsOn] = useState(true);
  const [subscribeOn, setSubscribeOn] = useState(true);
  const { content: c } = useContent();

  useEffect(() => {
    supabase
      .from("site_settings")
      .select("loyalty_enabled")
      .eq("id", 1)
      .single()
      .then(({ data }) => {
        if (data) setLoyaltyEnabled(!!data.loyalty_enabled);
      });
    supabase
      .from("shop_settings")
      .select("live")
      .eq("id", 1)
      .single()
      .then(({ data }) => {
        if (data) setShopLive(!!data.live);
      });
    supabase
      .from("special_events")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true)
      .then(({ count }) => setEventsOn((count || 0) > 0));
    supabase
      .from("subscription_settings")
      .select("enabled")
      .eq("id", 1)
      .single()
      .then(({ data }) => {
        if (data) setSubscribeOn(!!data.enabled);
      });
  }, []);

  return (
    <footer className="text-ink pt-[60px] pb-[30px] bg-cream">
      <div className="container">
        <div className="grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_1fr] gap-6 md:gap-10 pb-8 md:pb-12 border-b border-ink/15">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2.5 mb-4">
              <Image
                src="/images/header_logo.png"
                alt="The Slime Studio"
                width={170}
                height={53}
                className="default-logo w-[170px] h-auto object-contain"
              />
              <Image
                src="/images/logo.webp"
                alt="The Slime Studio"
                width={48}
                height={48}
                className="xmas-logo w-12 h-12 rounded-full object-cover bg-white ring-2 ring-amber-200 shadow"
              />
            </div>
            <p className="text-[0.9rem] leading-relaxed text-ink-soft">
              {c.footer_about}
            </p>
          </div>

          <div>
            <h4 className="font-display text-[1rem] mb-4 text-ink">Explore</h4>
            <ul className="space-y-2.5">
              <li><Link href="/about" className="text-[0.9rem] hover:text-ink transition-colors">About</Link></li>
              <li><Link href="/parties" className="text-[0.9rem] hover:text-ink transition-colors">Parties</Link></li>
              <li><Link href="/slime-making" className="text-[0.9rem] hover:text-ink transition-colors">Slime Making</Link></li>
              <li><Link href="/squishy-making" className="text-[0.9rem] hover:text-ink transition-colors">Squishy Making</Link></li>
              <li><Link href="/blog" className="text-[0.9rem] hover:text-ink transition-colors">Blog</Link></li>
              <li><Link href="/gallery" className="text-[0.9rem] hover:text-ink transition-colors">Gallery</Link></li>
              {shopLive && <li><Link href="/shop" className="text-[0.9rem] hover:text-ink transition-colors">Shop</Link></li>}
              <li><Link href="/ebook" className="text-[0.9rem] hover:text-ink transition-colors">Slime eBook</Link></li>
              {loyaltyEnabled && <li><Link href="/loyalty" className="text-[0.9rem] hover:text-ink transition-colors">Loyalty</Link></li>}
              {subscribeOn && <li><Link href="/subscribe" className="text-[0.9rem] hover:text-ink transition-colors">Subscribe</Link></li>}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-[1rem] mb-4 text-ink">Visit</h4>
            <ul className="space-y-2.5">
              <li><Link href="/booking" className="text-[0.9rem] hover:text-ink transition-colors">Book Now</Link></li>
              {eventsOn && <li><Link href="/events" className="text-[0.9rem] hover:text-ink transition-colors">Events</Link></li>}
              <li><Link href="/faqs" className="text-[0.9rem] hover:text-ink transition-colors">FAQs</Link></li>
              <li><Link href="/contact" className="text-[0.9rem] hover:text-ink transition-colors">Contact</Link></li>
            </ul>
          </div>

          <div className="col-span-2 md:col-span-1">
            <h4 className="font-display text-[1rem] mb-4 text-ink">Find Us</h4>
            <ul className="space-y-2.5">
              <li className="text-[0.9rem] text-ink-soft">{c.contact_address}</li>
              <li><a href={STUDIO_MAPS_URL} target="_blank" rel="noopener noreferrer" className="text-[0.9rem] hover:text-ink transition-colors">Get Directions</a></li>
              <li><a href={`mailto:${c.contact_email}`} className="text-[0.9rem] hover:text-ink transition-colors">{c.contact_email}</a></li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3 pt-6 text-[0.85rem] text-ink-soft">
          <p>{c.footer_copyright}</p>
          <div className="flex gap-4 items-center">
            <Link href="/press" className="text-[0.8rem] text-ink-soft/60 hover:text-ink transition-colors">Press</Link>
            <Link href="/privacy" className="text-[0.8rem] text-ink-soft/60 hover:text-ink transition-colors">Privacy</Link>
            <Link href="/admin" className="text-[0.8rem] text-ink-soft/60 hover:text-ink transition-colors">Admin</Link>
            <span className="text-ink-soft/40">·</span>
            <a href="https://www.wizzz.co.uk" target="_blank" rel="noopener" className="text-[0.8rem] text-ink-soft/60 hover:text-ink transition-colors">Designed by <span className="font-bold">wizzz.co.uk</span></a>
            <SocialLinks size={18} />
          </div>
        </div>
      </div>
    </footer>
  );
}
