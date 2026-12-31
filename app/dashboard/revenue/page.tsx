"use client";

import { useEffect, useState } from "react";
import { type Booking, type Subscriber, type SubscriptionSettings, supabase } from "@/lib/supabase";
import { localISODate } from "@/lib/time-slots";
import TableSkeleton from "@/components/TableSkeleton";

type ShopOrder = { total: number | string; payment_status: string; created_at: string };
type EventBooking = {
  total_price: number | string;
  payment_status: string;
  created_at?: string;
  instance?: { date?: string } | null;
};
type GiftCard = { initial_value: number | string; purchased_at: string | null; status?: string };

type RevenueEntry = { amount: number; date: string; source: string };

const SOURCES = [
  { key: "bookings", label: "Bookings", color: "bg-sky-blue-light" },
  { key: "events", label: "Special events", color: "bg-bright-lavender" },
  { key: "shop", label: "Shop orders", color: "bg-aquamarine" },
  { key: "ebook", label: "eBook sales", color: "bg-hot-pink" },
  { key: "gift_cards", label: "Gift cards", color: "bg-canary-yellow" },
] as const;

export default function RevenuePage() {
  const [entries, setEntries] = useState<RevenueEntry[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [subSettings, setSubSettings] = useState<SubscriptionSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [bksRes, subsRes, ordersRes, ebookRes, cardsRes, evbRes] = await Promise.all([
      fetch("/api/admin/bookings"),
      fetch("/api/admin/subscribers"),
      fetch("/api/admin/orders"),
      fetch("/api/admin/orders?kind=ebook"),
      fetch("/api/admin/gift-card-stats"),
      fetch("/api/admin/event-bookings"),
    ]);
    const bksData = await bksRes.json();
    const subsData = await subsRes.json();
    const ordersData = await ordersRes.json();
    const ebookData = await ebookRes.json();
    const cardsData = await cardsRes.json();
    const evbData = await evbRes.json();

    if (subsData.subscribers) setSubscribers(subsData.subscribers as Subscriber[]);
    const { data: ss } = await supabase.from("subscription_settings").select("*").eq("id", 1).single();
    if (ss) setSubSettings(ss as SubscriptionSettings);

    const paid = (status?: string | null) => status === "paid";
    // Revenue is dated by when the money was taken (created_at /
    // purchased_at) for every source — not the session date — so "today"
    // and monthly totals mean the same thing everywhere.
    const localDay = (iso?: string | null) => {
      if (!iso) return "";
      const d = new Date(iso);
      return isNaN(d.getTime()) ? "" : localISODate(d);
    };
    const all: RevenueEntry[] = [];

    for (const b of (bksData.bookings || []) as Booking[]) {
      if (!paid(b.payment_status)) continue;
      const d = localDay(b.created_at);
      if (d) all.push({ amount: Number(b.total_price) || 0, date: d, source: "bookings" });
    }
    for (const b of (evbData.bookings || []) as EventBooking[]) {
      if (!paid(b.payment_status)) continue;
      const d = localDay(b.created_at);
      if (d) all.push({ amount: Number(b.total_price) || 0, date: d, source: "events" });
    }
    for (const o of (ordersData.orders || []) as ShopOrder[]) {
      if (!paid(o.payment_status)) continue;
      const d = localDay(o.created_at);
      if (d) all.push({ amount: Number(o.total) || 0, date: d, source: "shop" });
    }
    for (const o of (ebookData.orders || []) as ShopOrder[]) {
      if (!paid(o.payment_status)) continue;
      const d = localDay(o.created_at);
      if (d) all.push({ amount: Number(o.total) || 0, date: d, source: "ebook" });
    }
    for (const c of (cardsData.cards || []) as GiftCard[]) {
      if (!c.purchased_at) continue;
      const d = localDay(c.purchased_at);
      if (d) all.push({ amount: Number(c.initial_value) || 0, date: d, source: "gift_cards" });
    }

    setEntries(all.filter((e) => e.amount > 0 && e.date));
    setLoading(false);
  }

  const totalRevenue = entries.reduce((s, e) => s + e.amount, 0);

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthStartStr = `${monthStart.getFullYear()}-${pad(monthStart.getMonth() + 1)}-01`;

  const thisMonthRevenue = entries.filter((e) => e.date >= monthStartStr && e.date <= todayStr).reduce((s, e) => s + e.amount, 0);
  const todayRevenue = entries.filter((e) => e.date === todayStr).reduce((s, e) => s + e.amount, 0);

  // Monthly breakdown — paid revenue grouped by the month of the sale/session
  const monthlyData: Record<string, { revenue: number; count: number }> = {};
  entries.forEach((e) => {
    const key = new Date(e.date + "T12:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" });
    if (!monthlyData[key]) monthlyData[key] = { revenue: 0, count: 0 };
    monthlyData[key].revenue += e.amount;
    monthlyData[key].count++;
  });
  const months = Object.entries(monthlyData).slice(0, 12);
  const maxRevenue = Math.max(...months.map(([, v]) => v.revenue), 1);

  // Revenue by source (all time, paid only)
  const bySource = SOURCES.map((s) => ({
    ...s,
    total: entries.filter((e) => e.source === s.key).reduce((sum, e) => sum + e.amount, 0),
    count: entries.filter((e) => e.source === s.key).length,
  }));
  const maxSource = Math.max(...bySource.map((s) => s.total), 1);

  const activeSubs = subscribers.filter((s) => s.status === "active").length;
  const subRevenue = subSettings ? activeSubs * Number(subSettings.price) : 0;

  return (
    <div className="py-8 md:py-10 px-5 md:px-10">
      <div className="mb-8">
        <h1 className="font-display text-[1.6rem] md:text-[2rem]">Revenue</h1>
        <p className="text-ink-soft text-[0.9rem] mt-1">All paid revenue, dated by when payment was taken — bookings, events, shop, eBook and gift cards.</p>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : (
        <>
          {/* Top stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5 mb-8">
            <div className="bg-white rounded-[20px] p-6 shadow-sm border-l-4 border-bright-lavender">
              <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-2">Total Revenue</div>
              <div className="font-display text-[1.8rem]">£{totalRevenue.toFixed(2)}</div>
            </div>
            <div className="bg-white rounded-[20px] p-6 shadow-sm border-l-4 border-green-400">
              <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-2">This Month</div>
              <div className="font-display text-[1.8rem] text-green-600">£{thisMonthRevenue.toFixed(2)}</div>
            </div>
            <div className="bg-white rounded-[20px] p-6 shadow-sm border-l-4 border-sky-blue-light">
              <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-2">Today</div>
              <div className="font-display text-[1.8rem]">£{todayRevenue.toFixed(2)}</div>
            </div>
            <div className="bg-white rounded-[20px] p-6 shadow-sm border-l-4 border-hot-pink">
              <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-2">Paid Orders</div>
              <div className="font-display text-[1.8rem]">{entries.length}</div>
            </div>
          </div>

          {/* Monthly breakdown chart */}
          <div className="bg-white rounded-[20px] p-8 shadow-sm mb-8">
            <h2 className="font-display text-[1.1rem] mb-6">Monthly Revenue</h2>
            {months.length === 0 ? (
              <div className="text-center py-8 text-ink-soft text-[0.9rem]">No revenue data yet.</div>
            ) : (
              <div className="space-y-4">
                {months.map(([month, data]) => (
                  <div key={month}>
                    <div className="flex justify-between text-[0.85rem] mb-1.5">
                      <span className="font-medium">{month} <span className="text-ink-soft">({data.count} sales)</span></span>
                      <span className="font-display">£{data.revenue.toFixed(2)}</span>
                    </div>
                    <div className="h-3 bg-ink/[0.06] rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-bright-lavender to-sky-blue-light" style={{ width: `${(data.revenue / maxRevenue) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-6 mb-8">
            {/* Revenue by source */}
            <div className="bg-white rounded-[20px] p-8 shadow-sm">
              <h2 className="font-display text-[1.1rem] mb-6">Revenue by Source</h2>
              <div className="space-y-4">
                {bySource.map((s) => (
                  <div key={s.key}>
                    <div className="flex justify-between text-[0.85rem] mb-1.5">
                      <span className="font-medium">{s.label} <span className="text-ink-soft">({s.count})</span></span>
                      <span className="font-display">£{s.total.toFixed(2)}</span>
                    </div>
                    <div className="h-2.5 bg-ink/[0.06] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${s.color}`} style={{ width: `${(s.total / maxSource) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Subscriptions */}
            <div className="bg-white rounded-[20px] p-8 shadow-sm">
              <h2 className="font-display text-[1.1rem] mb-6">Subscriptions</h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-1">Active Subs</div>
                  <div className="font-display text-[1.6rem]">{activeSubs}</div>
                </div>
                <div>
                  <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-1">Monthly Recurring</div>
                  <div className="font-display text-[1.6rem]">£{subRevenue.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-1">Total Signups</div>
                  <div className="font-display text-[1.6rem]">{subscribers.length}</div>
                </div>
                <div>
                  <div className="text-[0.75rem] text-ink-soft uppercase tracking-wider mb-1">Box Price</div>
                  <div className="font-display text-[1.6rem]">£{subSettings ? Number(subSettings.price).toFixed(2) : "--"}</div>
                </div>
              </div>
              <p className="text-[0.75rem] text-ink-soft mt-4">Recurring estimate — actual subscription charges aren&apos;t included in the totals above.</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
