import type { Metadata } from "next";
import Script from "next/script";
import { unstable_cache } from "next/cache";
import { Poppins, Creepster, Titan_One, Fredoka } from "next/font/google";
import "./globals.css";
import { supabaseAdmin, type SiteTheme } from "@/lib/supabase";
import MaintenanceGate from "@/components/MaintenanceGate";
import { CartProvider } from "@/components/CartContext";
import CartDrawer from "@/components/CartDrawer";
import AdPixels from "@/components/AdPixels";
import Preconnect from "@/components/Preconnect";

const SITE_URL = "https://theslimestudio.co.uk";

// Baking the seasonal theme into the SSR <html data-theme> means first-time
// visitors get the themed page from the first byte — the client-side flip
// (head script + MaintenanceGate) then only kicks in if the theme changed
// after this deploy. Without it, every cold load paints default first and
// repaints the whole page a few seconds in, which wrecks LCP. Cached briefly
// so dynamic pages don't hit Supabase per request; static pages fetch once
// at build time.
const getSiteTheme = unstable_cache(
  async (): Promise<SiteTheme> => {
    try {
      const { data } = await supabaseAdmin
        .from("site_settings")
        .select("theme, theme_end_date")
        .eq("id", 1)
        .single();
      const t = data?.theme;
      const expired =
        t && t !== "default" && data?.theme_end_date &&
        new Date(data.theme_end_date).getTime() < Date.now();
      return !expired && t && SEASONAL_THEMES.includes(t) ? t : "default";
    } catch {
      return "default";
    }
  },
  ["site-theme"],
  { revalidate: 60 }
);

// Opening hours for the LocalBusiness JSON-LD, derived live from the
// opening_hours table so schema.org data can't drift from reality (the old
// hardcoded hours claimed Sunday opened at 10:00 — it opens at 11:00).
// Sessions run 45 min, so close time = latest slot + 1 hour.
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const getOpeningHoursSpec = unstable_cache(
  async () => {
    try {
      const { data } = await supabaseAdmin
        .from("opening_hours")
        .select("day_of_week, is_open, time_slots")
        .eq("is_open", true);
      return (data || [])
        .filter((d) => Array.isArray(d.time_slots) && d.time_slots.length > 0)
        .map((d) => {
          const slots = (d.time_slots as string[]).slice().sort();
          const opens = slots[0];
          const [h, m] = slots[slots.length - 1].split(":").map(Number);
          const closeTotal = Math.min(h * 60 + m + 45, 23 * 60 + 59);
          const closes = `${String(Math.floor(closeTotal / 60)).padStart(2, "0")}:${String(closeTotal % 60).padStart(2, "0")}`;
          return {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: DAY_NAMES[d.day_of_week as number] || "Saturday",
            opens,
            closes,
          };
        });
    } catch {
      return [];
    }
  },
  ["opening-hours-spec"],
  { revalidate: 300 }
);

const poppins = Poppins({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-poppins",
  display: "swap",
});

// Display font used by the Halloween theme (html[data-theme="halloween"]).
const creepster = Creepster({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-creepster",
  display: "swap",
});

// Display font used by the Slime Lab theme (html[data-theme="lab"]).
const titanOne = Titan_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-titan",
  display: "swap",
});

// Display font used by the Christmas theme (html[data-theme="xmas"]).
// Fredoka — rounded and bold like the rest of the brand, unlike the old
// script face which was hard to read at heading sizes.
const xmas = Fredoka({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-xmas",
  display: "swap",
});

const SEASONAL_THEMES: SiteTheme[] = ["halloween", "lab", "mono", "xmas"];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "The Slime Studio — Create, Play & Discover Slime Magic in Norfolk",
    template: "%s — The Slime Studio",
  },
  description:
    "Hands-on slime-making sessions for children and families in Holt, Norfolk. Book a workshop, shop DIY kits, handmade slimes and accessories.",
  keywords: [
    "slime studio",
    "slime making",
    "kids activities Norfolk",
    "things to do Holt",
    "slime workshop",
    "children's activities",
    "slime party",
    "DIY slime kits",
    "handmade slime",
    "Norfolk family activities",
  ],
  authors: [{ name: "The Slime Studio" }],
  creator: "The Slime Studio",
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: SITE_URL,
    siteName: "The Slime Studio",
    title: "The Slime Studio — Create, Play & Discover Slime Magic in Norfolk",
    description:
      "Hands-on slime-making sessions for children and families in Holt, Norfolk. Book a workshop, shop DIY kits, handmade slimes and accessories.",
    images: [
      {
        url: "/images/slime_studio_pink_slime_experience.jpg.jpeg",
        width: 1200,
        height: 630,
        alt: "Children making slime at The Slime Studio in Holt, Norfolk",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Slime Studio — Slime-Making Sessions in Norfolk",
    description:
      "Hands-on slime-making sessions for children and families in Holt, Norfolk. Book your slot today!",
    images: ["/images/slime_studio_pink_slime_experience.jpg.jpeg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: SITE_URL,
  },
  icons: {
    // app/icon.png + app/apple-icon.png are picked up automatically by the
    // file convention — small files so browsers don't pull the 100KB+ logo
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteTheme = await getSiteTheme();
  const openingHoursSpec = await getOpeningHoursSpec();
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${creepster.variable} ${titanOne.variable} ${xmas.variable}`}
      data-theme={siteTheme === "default" ? undefined : siteTheme}
      suppressHydrationWarning
    >
      <head>
        <meta name="facebook-domain-verification" content="v7vy4a3rp37u3t887z6kbtpw16lqo8" />

        {/* Apply the cached site theme before first paint so returning visitors
            don't see a flash of the default theme — and kick off the live
            settings fetch immediately (long before React hydrates) so a
            seasonal theme flip repaints early instead of seconds after LCP.
            MaintenanceGate consumes window.__siteSettings and owns the
            maintenance-mode decision. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var KN=["halloween","lab","mono","xmas"];var p=location.pathname;if(/^\\/(admin|api|dashboard)/.test(p)){delete document.documentElement.dataset.theme}else{var t=localStorage.getItem("siteTheme"),e=localStorage.getItem("siteThemeEnd");if(KN.indexOf(t)>-1||t==="default"){if(t!=="default"&&e&&new Date(e).getTime()<Date.now())t="default";document.documentElement.dataset.theme=t}window.__siteSettings=fetch(${JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_URL || "")}+"/rest/v1/site_settings?select=maintenance_mode,theme,theme_end_date,launch_date&id=eq.1",{headers:{apikey:${JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "")},authorization:"Bearer "+${JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "")}}}).then(function(r){return r.json()}).then(function(rows){var s=rows&&rows[0];var exp=s&&s.theme_end_date&&new Date(s.theme_end_date).getTime()<Date.now();var preview=new URLSearchParams(location.search).get("theme");if(!preview){try{localStorage.removeItem("siteThemeAB")}catch(e){}if(s&&KN.indexOf(s.theme)>-1&&!exp){document.documentElement.dataset.theme=s.theme}else if(KN.indexOf(document.documentElement.dataset.theme)>-1){delete document.documentElement.dataset.theme}}return s||null}).catch(function(){return null})}}catch(e){}`,
          }}
        />

        {/* Google tag loads unconditionally with Consent Mode denied — GA4 and
            Google Ads get cookieless pings until the cookie banner grants
            storage, at which point AdPixels updates consent to granted. */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-QWN7QR5WH9"
          strategy="lazyOnload"
        />
        <Script id="gtag-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('consent', 'default', {
              ad_storage: 'denied',
              ad_user_data: 'denied',
              ad_personalization: 'denied',
              analytics_storage: 'denied'
            });
            gtag('js', new Date());
            gtag('config', 'G-QWN7QR5WH9');
          `}
        </Script>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "LocalBusiness",
              name: "The Slime Studio",
              image: "https://theslimestudio.co.uk/images/slime_studio_pink_slime_experience.jpg.jpeg",
              description:
                "Hands-on slime-making sessions for children and families in Holt, Norfolk. Book a workshop, shop DIY kits, handmade slimes and accessories.",
              url: "https://theslimestudio.co.uk",
              email: "studio@theslimestudio.co.uk",
              hasMap: "https://www.google.com/maps/dir/?api=1&destination=The%20Slime%20Studio%2C%20Unit%203%2C%20The%20Barn%2C%20Market%20Place%2C%20Holt%2C%20NR25%206BW",
              priceRange: "££",
              address: {
                "@type": "PostalAddress",
                streetAddress: "Unit 3, The Barn, Market Place",
                addressLocality: "Holt",
                addressRegion: "Norfolk",
                postalCode: "NR25 6BW",
                addressCountry: "GB",
              },
              geo: {
                "@type": "GeoCoordinates",
                latitude: "52.9060",
                longitude: "1.0897",
              },
              openingHoursSpecification: openingHoursSpec,
              sameAs: [
                "https://www.facebook.com/theslimestudio",
                "https://www.instagram.com/theslimestudio",
              ],
              // Lets Google show a "Book" action directly in search results.
              potentialAction: {
                "@type": "ReserveAction",
                target: {
                  "@type": "EntryPoint",
                  urlTemplate: "https://theslimestudio.co.uk/booking",
                },
                result: {
                  "@type": "Reservation",
                  name: "Slime-making session",
                },
              },
            }),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Service",
              name: "Slime-Making Sessions",
              serviceType: "Children's slime-making workshop",
              provider: { "@type": "LocalBusiness", name: "The Slime Studio", url: SITE_URL },
              areaServed: [
                { "@type": "City", name: "Holt" },
                { "@type": "AdministrativeArea", name: "North Walsham" },
                { "@type": "AdministrativeArea", name: "Norwich" },
                { "@type": "AdministrativeArea", name: "Cromer" },
                { "@type": "AdministrativeArea", name: "Sheringham" },
                { "@type": "AdministrativeArea", name: "Fakenham" },
                { "@type": "AdministrativeArea", name: "Great Yarmouth" },
                { "@type": "AdministrativeArea", name: "King's Lynn" },
                { "@type": "AdministrativeArea", name: "Norfolk" },
              ],
              offers: {
                "@type": "Offer",
                price: "15.00",
                priceCurrency: "GBP",
                availability: "https://schema.org/InStock",
                url: `${SITE_URL}/booking`,
                description: "45-minute hands-on slime-making session, up to 15 slime makers per slot",
              },
            }),
          }}
        />
      </head>
      <body>
        <AdPixels />
        <Preconnect />
        <MaintenanceGate>
          <CartProvider>
            {children}
            <CartDrawer />
          </CartProvider>
        </MaintenanceGate>
      </body>
    </html>
  );
}
