"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { ToastProvider } from "@/components/Toast";
import {
  HomeIcon, DollarIcon, CalendarIcon, ClockIcon, ShoppingBagIcon,
  PackageIcon, MailIcon, UsersIcon, SettingsIcon, FileTextIcon,
  InboxIcon, DownloadIcon, GiftIcon, PhotoIcon, TagIcon, TrendingUpIcon, BellIcon,
  BarChartIcon, BoardIcon,
} from "@/components/AdminIcons";

const navSections = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", Icon: HomeIcon },
      { href: "/dashboard/tasks", label: "Task Board", Icon: BoardIcon },
      { href: "/dashboard/notifications", label: "Notifications", Icon: BellIcon, badge: true },
    ],
  },
  {
    label: "Bookings",
    items: [
      { href: "/dashboard/bookings", label: "Bookings", Icon: CalendarIcon },
      { href: "/dashboard/events", label: "Special Events", Icon: CalendarIcon },
      { href: "/dashboard/opening-hours", label: "Opening Hours", Icon: ClockIcon },
      { href: "/dashboard/waitlist", label: "Waitlist", Icon: UsersIcon },
    ],
  },
  {
    label: "Shop",
    items: [
      { href: "/dashboard/shop", label: "Shop", Icon: ShoppingBagIcon },
      { href: "/dashboard/orders", label: "Orders", Icon: PackageIcon },
      { href: "/dashboard/ebook", label: "eBook", Icon: FileTextIcon },
      { href: "/dashboard/gift-cards", label: "Gift Cards", Icon: GiftIcon },
      { href: "/dashboard/discount-codes", label: "Discount Codes", Icon: TagIcon },
      { href: "/dashboard/loyalty", label: "Loyalty", Icon: GiftIcon },
      { href: "/dashboard/gallery", label: "Gallery", Icon: PhotoIcon },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/dashboard/customers", label: "Customers", Icon: UsersIcon },
      { href: "/dashboard/subscribers", label: "Subscribers", Icon: UsersIcon },
      { href: "/dashboard/subscriptions", label: "Subscription Box", Icon: PackageIcon },
      { href: "/dashboard/enquiries", label: "Enquiries", Icon: MailIcon },
    ],
  },
  {
    label: "Growth",
    items: [
      { href: "/dashboard/revenue", label: "Revenue", Icon: DollarIcon },
      { href: "/dashboard/analytics", label: "Analytics", Icon: BarChartIcon },
      { href: "/dashboard/ads", label: "Ad Management", Icon: TrendingUpIcon },
      { href: "/dashboard/marketing", label: "Ad Creatives", Icon: PhotoIcon },
      { href: "/dashboard/emails", label: "Email Hub", Icon: MailIcon },
      { href: "/dashboard/campaigns", label: "Compose Campaign", Icon: MailIcon },
      { href: "/dashboard/email-logs", label: "Email Logs", Icon: InboxIcon },
    ],
  },
  {
    label: "Settings",
    items: [
      { href: "/dashboard/settings", label: "Settings", Icon: SettingsIcon },
      { href: "/dashboard/content", label: "Content", Icon: FileTextIcon },
      { href: "/dashboard/faqs", label: "FAQs", Icon: FileTextIcon },
      { href: "/dashboard/export", label: "Export Data", Icon: DownloadIcon },
    ],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authed, setAuthed] = useState(false);
  const [adminName, setAdminName] = useState("Admin");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    fetch("/api/session").then(async (res) => {
      if (!res.ok) {
        router.push("/admin");
      } else {
        const data = await res.json();
        setAdminName(data.name || "Admin");
        setAuthed(true);
      }
    });
  }, [router]);

  // Poll unread notifications count
  useEffect(() => {
    if (!authed) return;
    const load = () =>
      fetch("/api/admin/notifications")
        .then((r) => r.json())
        .then((d) => setUnread(d.unread || 0))
        .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [authed, pathname]);

  async function handleLogout() {
    await fetch("/api/logout", { method: "POST" });
    router.push("/admin");
  }

  const initials = adminName.charAt(0).toUpperCase();

  if (!authed) {
    return (
      <div className="min-h-screen grid place-items-center bg-cream text-ink-soft">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-[3px] border-ink/20 border-t-bright-lavender rounded-full animate-spin" />
          <span className="text-[0.9rem]">Loading admin panel...</span>
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-cream md:flex">
        {/* Mobile top bar */}
        <div className="md:hidden bg-ink flex items-center justify-between px-5 py-4 sticky top-0 z-50 border-b border-white/10">
          <Link href="/dashboard">
            <Image
              src="/images/header_logo.png"
              alt="The Slime Studio"
              width={120}
              height={38}
              className="h-9 w-auto rounded-md bg-white px-2 py-1"
            />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/notifications"
              className="relative w-10 h-10 rounded-full bg-white/10 text-white grid place-items-center transition-colors hover:bg-white/20"
              aria-label="Notifications"
            >
              <BellIcon size={18} />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-hot-pink text-white text-[0.6rem] font-semibold grid place-items-center">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="w-10 h-10 rounded-full bg-white/10 text-white grid place-items-center transition-colors hover:bg-white/20"
              aria-label="Toggle menu"
            >
            {mobileOpen ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
            )}
          </button>
          </div>
        </div>

        {/* Sidebar */}
        <aside
          className={`bg-ink md:w-64 md:flex-shrink-0 md:min-h-screen md:flex md:flex-col md:sticky md:top-0 fixed inset-x-0 top-[53px] bottom-0 z-40 overflow-y-auto md:static md:top-0 transition-transform duration-300 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          }`}
        >
          {/* Desktop header */}
          <div className="hidden md:block px-6 pt-8 pb-6">
            <div className="flex items-center gap-3">
              <Image
                src="/images/header_logo.png"
                alt="The Slime Studio"
                width={150}
                height={47}
                className="w-[150px] h-auto rounded-lg bg-white px-2 py-1.5"
              />
              <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-white/40 mt-0.5">Admin Console</p>
            </div>
          </div>

          {/* Nav */}
          <nav className="px-3 py-4 md:py-0 flex-1 overflow-y-auto">
            {navSections.map((section, si) => (
              <div key={section.label} className={si > 0 ? "mt-5" : ""}>
                <div className="px-4 mb-2 text-[0.68rem] uppercase tracking-[0.16em] text-white/35 font-bold">{section.label}</div>
                <ul className="space-y-1">
                  {section.items.map((item) => {
                    const active = pathname === item.href;
                    const { Icon } = item;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={`relative flex items-center gap-3 px-4 py-2.5 rounded-lg text-[0.92rem] font-medium transition-all ${
                            active
                              ? "bg-bright-lavender/15 text-white"
                              : "text-white/60 hover:bg-white/8 hover:text-white"
                          }`}
                        >
                          {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 rounded-r-full bg-bright-lavender" />}
                          <Icon size={19} className={active ? "text-bright-lavender" : "text-white/45"} />
                          {item.label}
                          {item.href === "/dashboard/notifications" && unread > 0 && (
                            <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-hot-pink text-white text-[0.65rem] font-semibold grid place-items-center">
                              {unread > 99 ? "99+" : unread}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          {/* User + actions */}
          <div className="px-3 pb-5 md:pb-6 pt-4 border-t border-white/10">
            <div className="flex items-center gap-3 px-4 py-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-bright-lavender to-sky-blue-light grid place-items-center font-display text-sm font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="text-[0.88rem] font-semibold text-white truncate">{adminName}</div>
                <div className="text-[0.7rem] font-medium uppercase tracking-wider text-white/40">Studio Owner</div>
              </div>
            </div>
            <div className="flex gap-2">
              <Link
                href="/"
                className="flex-1 px-3 py-2.5 rounded-lg bg-white/10 text-white text-[0.82rem] font-medium text-center hover:bg-white/20 transition-colors"
              >
                View Site
              </Link>
              <button
                onClick={handleLogout}
                className="flex-1 px-3 py-2.5 rounded-lg bg-white/10 text-white text-[0.82rem] font-medium hover:bg-white/20 transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile backdrop */}
        {mobileOpen && (
          <div
            className="fixed inset-0 bg-ink/30 z-30 md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Main content */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </ToastProvider>
  );
}
