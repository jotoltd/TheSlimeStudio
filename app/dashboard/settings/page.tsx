"use client";

import { useEffect, useState } from "react";
import { type BookingSettings, type SiteSettings, type SiteTheme, TIME_SLOTS as DEFAULT_SLOTS, SLOT_CAPACITY as DEFAULT_CAP, MAX_DAILY_BOOKINGS as DEFAULT_MAX, STAMPS_PER_REWARD as DEFAULT_STAMPS } from "@/lib/supabase";
import { SPIN_CONFIG_KEY, SPIN_SEGMENTS_DEFAULT, MAX_SPIN_SEGMENTS, parseSpinSegments, type SpinSegment } from "@/lib/spin-prizes";

const THEME_OPTIONS: { key: SiteTheme; icon: string; name: string; desc: string; swatch: string }[] = [
  {
    key: "default",
    icon: "🫧",
    name: "Slime Studio",
    desc: "The classic pastel look",
    swatch: "linear-gradient(135deg, #abf7dc 0%, #ffc4fb 100%)",
  },
  {
    key: "lab",
    icon: "🧪",
    name: "Slime Lab",
    desc: "Dark & edgy — green/cyan, sharp corners",
    swatch: "linear-gradient(135deg, #0d1216 0%, #12231b 55%, #4ade80 140%)",
  },
  {
    key: "mono",
    icon: "◼️",
    name: "Mono Studio",
    desc: "Minimal — black & white, split hero, no rounded corners",
    swatch: "linear-gradient(135deg, #ffffff 0%, #d4d4d4 55%, #111 140%)",
  },
  {
    key: "xmas",
    icon: "🎄",
    name: "Christmas",
    desc: "Festive — pine green, santa red, gold accents",
    swatch: "linear-gradient(135deg, #0f2419 0%, #1a4d2e 50%, #dc2626 130%)",
  },
  {
    key: "halloween",
    icon: "🎃",
    name: "Halloween",
    desc: "Spooky dark mode — pumpkins, bats & cobwebs",
    swatch: "linear-gradient(135deg, #14092a 0%, #4a1d52 55%, #ff7300 140%)",
  },
];

export default function SettingsPage() {
  const [tab, setTab] = useState<"site" | "bookings" | "payments" | "loyalty" | "ads" | "admins">("site");

  // Site settings
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [maintDate, setMaintDate] = useState("");
  const [savingMaint, setSavingMaint] = useState(false);
  const [theme, setTheme] = useState<SiteTheme>("default");
  const [savingTheme, setSavingTheme] = useState(false);
  const [themeMsg, setThemeMsg] = useState("");

  // Loyalty settings
  const [stampsPerReward, setStampsPerReward] = useState(DEFAULT_STAMPS);
  const [savingLoyalty, setSavingLoyalty] = useState(false);
  const [loyaltyMsg, setLoyaltyMsg] = useState("");

  // Spin to Win wheel (stored in site_content, not site_settings)
  const [spinEnabled, setSpinEnabled] = useState(true);
  const [spinAutopopup, setSpinAutopopup] = useState(true);
  const [spinMsg, setSpinMsg] = useState("");
  const [spinPrizes, setSpinPrizes] = useState<SpinSegment[]>(SPIN_SEGMENTS_DEFAULT);
  const [savingPrizes, setSavingPrizes] = useState(false);
  const [prizeMsg, setPrizeMsg] = useState("");

  // Pressie unwrap game (site_content.present_game_enabled)
  const [pressiesEnabled, setPressiesEnabled] = useState(true);
  const [pressieMsg, setPressieMsg] = useState("");

  // Stripe settings
  const [stripeMode, setStripeMode] = useState<"live" | "test">("test");
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [stripeMsg, setStripeMsg] = useState("");

  // Payment provider
  const [paymentProvider, setPaymentProvider] = useState<"stripe" | "sumup">("stripe");
  const [switchingProvider, setSwitchingProvider] = useState(false);
  const [providerMsg, setProviderMsg] = useState("");

  // Booking settings
  const [price, setPrice] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);
  const [priceMsg, setPriceMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [slotsText, setSlotsText] = useState(DEFAULT_SLOTS.join("\n"));
  const [slotCapacity, setSlotCapacity] = useState(DEFAULT_CAP);
  const [maxDaily, setMaxDaily] = useState(DEFAULT_MAX);
  const [savingSlots, setSavingSlots] = useState(false);
  const [slotsMsg, setSlotsMsg] = useState("");

  // Ad & marketing tracking
  const [fbPixelId, setFbPixelId] = useState("");
  const [fbPixelEnabled, setFbPixelEnabled] = useState(false);
  const [gaMeasurementId, setGaMeasurementId] = useState("");
  const [gaEnabled, setGaEnabled] = useState(false);
  const [tiktokPixelId, setTiktokPixelId] = useState("");
  const [tiktokPixelEnabled, setTiktokPixelEnabled] = useState(false);
  const [googleAdsId, setGoogleAdsId] = useState("");
  const [googleAdsEnabled, setGoogleAdsEnabled] = useState(false);
  const [snapchatPixelId, setSnapchatPixelId] = useState("");
  const [snapchatPixelEnabled, setSnapchatPixelEnabled] = useState(false);
  const [savingAds, setSavingAds] = useState(false);
  const [adsMsg, setAdsMsg] = useState("");
  const [openGuide, setOpenGuide] = useState<string | null>(null);

  // Admin accounts
  const [adminList, setAdminList] = useState<{ id: string; username: string; display_name: string; created_at: string }[]>([]);
  const [newAdminUser, setNewAdminUser] = useState("");
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminPass, setNewAdminPass] = useState("");
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminMsg, setAdminMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [resetPwFor, setResetPwFor] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState("");

  useEffect(() => { loadAll(); }, []);

  async function loadAll() {
    const ssRes = await fetch("/api/admin/settings?table=site_settings");
    const ssRows = ssRes.ok ? ((await ssRes.json()).rows || []) : [];
    const ss = ssRows.find((r: { id: number }) => r.id === 1) || ssRows[0];
    if (ss) {
      const s = ss as SiteSettings;
      setSiteSettings(s);
      setMaintDate(new Date(s.launch_date).toISOString().slice(0, 16));
      if (s.stamps_per_reward) setStampsPerReward(s.stamps_per_reward);
      setFbPixelId(s.fb_pixel_id || "");
      setFbPixelEnabled(!!s.fb_pixel_enabled);
      setGaMeasurementId(s.ga_measurement_id || "");
      setGaEnabled(!!s.ga_enabled);
      setTiktokPixelId(s.tiktok_pixel_id || "");
      setTiktokPixelEnabled(!!s.tiktok_pixel_enabled);
      setGoogleAdsId(s.google_ads_id || "");
      setGoogleAdsEnabled(!!s.google_ads_enabled);
      setSnapchatPixelId(s.snapchat_pixel_id || "");
      setSnapchatPixelEnabled(!!s.snapchat_pixel_enabled);
      setTheme(s.theme && THEME_OPTIONS.some((t) => t.key === s.theme) ? s.theme : "default");
    }

    try {
      const res = await fetch("/api/stripe-mode");
      const data = await res.json();
      if (data.mode) setStripeMode(data.mode);
      setStripeConfigured(data.configured);
    } catch {}

    try {
      const res = await fetch("/api/payment-provider");
      const data = await res.json();
      if (data.provider) setPaymentProvider(data.provider);
    } catch {}

    const bsRes = await fetch("/api/admin/settings?table=booking_settings");
    const bsRows = bsRes.ok ? ((await bsRes.json()).rows || []) : [];
    const bs = bsRows.find((r: { id: number }) => r.id === 1) || bsRows[0];
    if (bs) {
      const s = bs as BookingSettings;
      setPrice(String(s.price_per_person));
      if (s.time_slots && s.time_slots.length > 0) setSlotsText(s.time_slots.join("\n"));
      if (s.slot_capacity) setSlotCapacity(s.slot_capacity);
      if (s.max_daily_bookings) setMaxDaily(s.max_daily_bookings);
    }

    try {
      const res = await fetch("/api/admin/admins");
      const data = await res.json();
      if (data.admins) setAdminList(data.admins);
    } catch {}

    try {
      const res = await fetch("/api/admin/content");
      const data = await res.json();
      const map = data.content || {};
      setSpinEnabled(map.spin_wheel_enabled !== "false");
      setSpinAutopopup(map.spin_wheel_autopopup !== "false");
      setSpinPrizes(parseSpinSegments(map[SPIN_CONFIG_KEY]));
      setPressiesEnabled(map.present_game_enabled !== "false");
    } catch {}
  }

  async function addAdmin() {
    setSavingAdmin(true); setAdminMsg(null);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: newAdminUser, display_name: newAdminName, password: newAdminPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminMsg({ type: "err", text: data.error || "Failed to add admin" });
      } else {
        setAdminMsg({ type: "ok", text: `Admin @${data.admin.username} created` });
        setNewAdminUser(""); setNewAdminName(""); setNewAdminPass("");
        setAdminList((prev) => [...prev, data.admin]);
      }
    } catch {
      setAdminMsg({ type: "err", text: "Network error" });
    }
    setSavingAdmin(false);
  }

  async function removeAdmin(id: string, username: string) {
    if (!confirm(`Remove admin @${username}? They will no longer be able to log in.`)) return;
    const res = await fetch(`/api/admin/admins?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setAdminMsg({ type: "err", text: data.error || "Failed to remove admin" });
    } else {
      setAdminList((prev) => prev.filter((a) => a.id !== id));
    }
  }

  async function saveResetPw(id: string) {
    const res = await fetch("/api/admin/admins", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, password: resetPw }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAdminMsg({ type: "err", text: data.error || "Failed to update password" });
    } else {
      setAdminMsg({ type: "ok", text: "Password updated" });
      setResetPwFor(null); setResetPw("");
    }
  }

  // Settings writes go through the admin API — direct table updates are no
  // longer permitted for the anon client.
  async function saveSettings(table: string, patch: Record<string, unknown>): Promise<string | null> {
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table, id: 1, patch }),
      });
      const data = await res.json();
      return res.ok ? null : (data.error || "Failed to save");
    } catch {
      return "Network error";
    }
  }

  async function toggleMaintenance() {
    if (!siteSettings) return;
    const newVal = !siteSettings.maintenance_mode;
    setSiteSettings({ ...siteSettings, maintenance_mode: newVal });
    await saveSettings("site_settings", { maintenance_mode: newVal });
  }

  async function toggleLoyalty() {
    if (!siteSettings) return;
    const newVal = !siteSettings.loyalty_enabled;
    setSiteSettings({ ...siteSettings, loyalty_enabled: newVal });
    await saveSettings("site_settings", { loyalty_enabled: newVal });
  }

  async function toggleReferrals() {
    if (!siteSettings) return;
    const newVal = !(siteSettings.referrals_enabled ?? true);
    setSiteSettings({ ...siteSettings, referrals_enabled: newVal });
    const err = await saveSettings("site_settings", { referrals_enabled: newVal });
    if (err) setSiteSettings({ ...siteSettings, referrals_enabled: !newVal });
  }

  async function saveContentEntries(entries: Record<string, string>) {
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      return res.ok ? null : "Failed to save";
    } catch {
      return "Network error";
    }
  }

  async function saveSpinFlag(key: string, val: boolean) {
    return saveContentEntries({ [key]: val ? "true" : "false" });
  }

  async function toggleSpinEnabled() {
    const nv = !spinEnabled;
    setSpinEnabled(nv); setSpinMsg("");
    const err = await saveSpinFlag("spin_wheel_enabled", nv);
    if (err) { setSpinEnabled(!nv); setSpinMsg(err); }
  }

  async function toggleSpinAutopopup() {
    const nv = !spinAutopopup;
    setSpinAutopopup(nv); setSpinMsg("");
    const err = await saveSpinFlag("spin_wheel_autopopup", nv);
    if (err) { setSpinAutopopup(!nv); setSpinMsg(err); }
  }

  async function togglePressies() {
    const nv = !pressiesEnabled;
    setPressiesEnabled(nv); setPressieMsg("");
    const err = await saveSpinFlag("present_game_enabled", nv);
    if (err) { setPressiesEnabled(!nv); setPressieMsg(err); }
  }

  function updatePrize(i: number, patch: Partial<SpinSegment>) {
    setSpinPrizes((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  }

  function addPrize() {
    if (spinPrizes.length >= MAX_SPIN_SEGMENTS) return;
    setSpinPrizes((prev) => [...prev, { label: "NEW PRIZE", win: true, discountType: "percentage", value: 10, weight: 10 }]);
  }

  function removePrize(i: number) {
    setSpinPrizes((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function savePrizes() {
    setSavingPrizes(true); setPrizeMsg("");
    const err = await saveContentEntries({ [SPIN_CONFIG_KEY]: JSON.stringify(spinPrizes) });
    setSavingPrizes(false);
    setPrizeMsg(err || "Prizes saved — live on the wheel within a minute.");
  }

  async function saveLoyaltySettings() {
    if (stampsPerReward < 1) { setLoyaltyMsg("Stamps per reward must be at least 1"); return; }
    setSavingLoyalty(true); setLoyaltyMsg("");
    const err = await saveSettings("site_settings", { stamps_per_reward: stampsPerReward });
    setSavingLoyalty(false);
    if (err) setLoyaltyMsg("Failed to save: " + err);
    else setLoyaltyMsg("Loyalty settings saved!");
  }

  async function switchTheme(newTheme: SiteTheme) {
    if (newTheme === theme) return;
    const previous = theme;
    setTheme(newTheme);
    setThemeMsg("");
    setSavingTheme(true);
    const err = await saveSettings("site_settings", { theme: newTheme });
    setSavingTheme(false);
    if (err) {
      setTheme(previous);
      setThemeMsg("Failed to save: " + err);
    } else {
      const label = THEME_OPTIONS.find((t) => t.key === newTheme);
      setThemeMsg(label ? `${label.icon} ${label.name} theme is live!` : "Theme saved.");
    }
  }

  async function saveThemeEndDate(dateStr: string) {
    if (!siteSettings) return;
    // Theme shows until the end of the chosen day, then the site reverts to default.
    const iso = dateStr ? new Date(dateStr + "T23:59:59").toISOString() : null;
    setSiteSettings({ ...siteSettings, theme_end_date: iso });
    const err = await saveSettings("site_settings", { theme_end_date: iso });
    if (err) {
      setThemeMsg("Failed to save: " + err);
    } else {
      setThemeMsg(dateStr
        ? `Theme will switch back to Slime Studio after ${new Date(dateStr + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
        : "Theme end date cleared — it will stay until you change it");
    }
  }

  async function saveMaintDate() {
    if (!maintDate) return;
    setSavingMaint(true);
    const isoDate = new Date(maintDate).toISOString();
    await saveSettings("site_settings", { launch_date: isoDate });
    setSavingMaint(false);
    loadAll();
  }

  async function switchStripeMode(newMode: "live" | "test") {
    setSwitchingMode(true);
    setStripeMsg("");
    try {
      const res = await fetch("/api/stripe-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: newMode }),
      });
      const data = await res.json();
      if (data.note) setStripeMsg(data.note);
    } catch {}
    setSwitchingMode(false);
  }

  async function switchPaymentProvider(newProvider: "stripe" | "sumup") {
    setSwitchingProvider(true);
    setProviderMsg("");
    try {
      const res = await fetch("/api/payment-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: newProvider }),
      });
      const data = await res.json();
      if (data.success) {
        setPaymentProvider(newProvider);
        setProviderMsg(`Switched to ${newProvider === "sumup" ? "SumUp" : "Stripe"}`);
      } else {
        setProviderMsg(data.error || "Failed to switch provider");
      }
    } catch {
      setProviderMsg("Failed to switch provider");
    }
    setSwitchingProvider(false);
  }

  async function savePrice() {
    const value = parseFloat(price);
    if (isNaN(value) || value < 0) { setPriceMsg({ type: "err", text: "Please enter a valid price." }); return; }
    setSavingPrice(true); setPriceMsg(null);
    const err = await saveSettings("booking_settings", { price_per_person: value });
    setSavingPrice(false);
    if (err) setPriceMsg({ type: "err", text: "Failed to save." });
    else setPriceMsg({ type: "ok", text: "Price updated successfully!" });
  }

  async function saveAds() {
    setSavingAds(true); setAdsMsg("");
    const err = await saveSettings("site_settings", {
      fb_pixel_id: fbPixelId || null,
      fb_pixel_enabled: fbPixelEnabled,
      ga_measurement_id: gaMeasurementId || null,
      ga_enabled: gaEnabled,
      tiktok_pixel_id: tiktokPixelId || null,
      tiktok_pixel_enabled: tiktokPixelEnabled,
      google_ads_id: googleAdsId || null,
      google_ads_enabled: googleAdsEnabled,
      snapchat_pixel_id: snapchatPixelId || null,
      snapchat_pixel_enabled: snapchatPixelEnabled,
    });
    setSavingAds(false);
    if (err) setAdsMsg("Failed: " + err);
    else setAdsMsg("Marketing settings saved!");
  }

  async function saveSlotConfig() {
    if (slotCapacity < 1) { setSlotsMsg("Max people per slot must be at least 1"); return; }
    if (maxDaily < 1) { setSlotsMsg("Max daily bookings must be at least 1"); return; }
    setSavingSlots(true); setSlotsMsg("");
    const parsedSlots = slotsText.split("\n").map((s) => s.trim()).filter(Boolean);
    const err = await saveSettings("booking_settings", {
      time_slots: parsedSlots,
      slot_capacity: slotCapacity,
      max_daily_bookings: maxDaily,
    });
    setSavingSlots(false);
    if (err) setSlotsMsg("Failed to save: " + err);
    else setSlotsMsg("Settings saved!");
  }

  const tabs = [
    { key: "site" as const, icon: "🌐", label: "Site" },
    { key: "bookings" as const, icon: "📅", label: "Bookings" },
    { key: "loyalty" as const, icon: "⭐", label: "Loyalty" },
    { key: "payments" as const, icon: "💳", label: "Payments" },
    { key: "ads" as const, icon: "📊", label: "Marketing" },
    { key: "admins" as const, icon: "👤", label: "Admins" },
  ];

  return (
    <div className="py-8 md:py-10 px-5 md:px-10">
      <div className="mb-8">
        <h1 className="font-display text-[1.6rem] md:text-[2rem]">Settings</h1>
        <p className="text-ink-soft text-[0.9rem] mt-1">Configure your site, booking rules, and payment settings.</p>
      </div>

      <div className="flex gap-2 mb-6 flex-wrap">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-5 py-2.5 rounded-full text-[0.9rem] font-medium transition-all flex items-center gap-2 ${tab === t.key ? "bg-sky-blue-light text-ink shadow-sm" : "bg-white text-ink hover:bg-sky-blue-light/20"}`}>
            <span>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Site tab */}
      {tab === "site" && (
        <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
            <div>
              <h2 className="font-display text-[1.1rem] mb-1">Maintenance Mode</h2>
              <p className="text-[0.85rem] text-ink-soft">
                {siteSettings?.maintenance_mode
                  ? "ON — entire website is offline, showing countdown page"
                  : "OFF — website is live and accessible to everyone"}
              </p>
            </div>
            <button
              onClick={toggleMaintenance}
              className={`relative w-16 h-9 rounded-full transition-colors ${siteSettings?.maintenance_mode ? "bg-red-400" : "bg-ink/15"}`}
            >
              <span
                className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow-sm transition-transform ${
                  siteSettings?.maintenance_mode ? "translate-x-7" : ""
                }`}
              />
            </button>
          </div>
          <div className="border-t border-ink/[0.08] pt-6 mt-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h2 className="font-display text-[1.1rem] mb-1">Loyalty Programme</h2>
                <p className="text-[0.85rem] text-ink-soft">
                  {siteSettings?.loyalty_enabled
                    ? "ON — customers earn stamps per booking and can check their card online"
                    : "OFF — loyalty page is hidden and stamps are not awarded"}
                </p>
              </div>
              <button
                onClick={toggleLoyalty}
                className={`relative w-16 h-9 rounded-full transition-colors ${siteSettings?.loyalty_enabled ? "bg-green-400" : "bg-ink/15"}`}
              >
                <span
                  className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow-sm transition-transform ${
                    siteSettings?.loyalty_enabled ? "translate-x-7" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="border-t border-ink/[0.08] pt-6 mt-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h2 className="font-display text-[1.1rem] mb-1">🎡 Spin to Win Wheel</h2>
                <p className="text-[0.85rem] text-ink-soft">
                  {spinEnabled
                    ? "ON — floating button on public pages, visitors can win discount codes"
                    : "OFF — wheel hidden and spins are rejected"}
                </p>
              </div>
              <button
                onClick={toggleSpinEnabled}
                className={`relative w-16 h-9 rounded-full transition-colors ${spinEnabled ? "bg-green-400" : "bg-ink/15"}`}
              >
                <span
                  className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow-sm transition-transform ${
                    spinEnabled ? "translate-x-7" : ""
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-4 mt-5 pl-1">
              <div>
                <p className="text-[0.9rem] font-medium text-ink">Auto-popup on visit</p>
                <p className="text-[0.8rem] text-ink-soft">
                  {spinAutopopup
                    ? "ON — wheel pops up once per visitor ~8s after landing"
                    : "OFF — visitors must tap the floating button"}
                </p>
              </div>
              <button
                onClick={toggleSpinAutopopup}
                disabled={!spinEnabled}
                className={`relative w-16 h-9 rounded-full transition-colors ${spinAutopopup && spinEnabled ? "bg-green-400" : "bg-ink/15"} disabled:opacity-50`}
              >
                <span
                  className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow-sm transition-transform ${
                    spinAutopopup && spinEnabled ? "translate-x-7" : ""
                  }`}
                />
              </button>
            </div>
            {spinMsg && <p className="text-[0.85rem] mt-3 text-red-600">{spinMsg}</p>}

            {/* Prize table editor */}
            <div className="border-t border-ink/[0.08] mt-5 pt-5">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
                <div>
                  <p className="text-[0.9rem] font-medium text-ink">Wheel prizes</p>
                  <p className="text-[0.78rem] text-ink-soft">
                    Weight = odds (higher = more likely). At least one prize and one &quot;better luck&quot; segment required.
                  </p>
                </div>
                <button
                  onClick={addPrize}
                  disabled={spinPrizes.length >= MAX_SPIN_SEGMENTS}
                  className="px-3 py-1.5 rounded-full bg-ink/5 text-ink text-[0.8rem] font-medium hover:bg-ink/10 disabled:opacity-50 transition-colors"
                >
                  + Add segment
                </button>
              </div>
              <div className="space-y-2 mt-3">
                {spinPrizes.map((seg, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 bg-ink/[0.03] rounded-xl px-3 py-2">
                    <input
                      value={seg.label}
                      onChange={(e) => updatePrize(i, { label: e.target.value })}
                      maxLength={24}
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-ink/15 text-[0.85rem] focus:outline-none focus:border-sky-blue-light"
                      placeholder="Label"
                    />
                    <select
                      value={seg.win ? "win" : "lose"}
                      onChange={(e) => {
                        const win = e.target.value === "win";
                        updatePrize(i, win
                          ? { win, discountType: seg.discountType || "percentage", value: seg.value || 10 }
                          : { win, discountType: undefined, value: undefined });
                      }}
                      className="px-2 py-1.5 rounded-lg border border-ink/15 text-[0.85rem] bg-white"
                    >
                      <option value="win">Prize</option>
                      <option value="lose">Better luck</option>
                    </select>
                    {seg.win && (
                      <>
                        <select
                          value={seg.discountType || "percentage"}
                          onChange={(e) => updatePrize(i, { discountType: e.target.value as "percentage" | "fixed" })}
                          className="px-2 py-1.5 rounded-lg border border-ink/15 text-[0.85rem] bg-white"
                        >
                          <option value="percentage">% off</option>
                          <option value="fixed">£ off</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={seg.value ?? ""}
                          onChange={(e) => updatePrize(i, { value: parseFloat(e.target.value) || undefined })}
                          className="w-16 px-2 py-1.5 rounded-lg border border-ink/15 text-[0.85rem]"
                          placeholder="Amt"
                        />
                      </>
                    )}
                    <label className="flex items-center gap-1 text-[0.78rem] text-ink-soft">
                      Weight
                      <input
                        type="number"
                        min={1}
                        value={seg.weight}
                        onChange={(e) => updatePrize(i, { weight: Math.max(1, parseInt(e.target.value) || 1) })}
                        className="w-16 px-2 py-1.5 rounded-lg border border-ink/15 text-[0.85rem]"
                      />
                    </label>
                    <button
                      onClick={() => removePrize(i)}
                      disabled={spinPrizes.length <= 2}
                      className="ml-auto w-7 h-7 rounded-full text-ink/40 hover:text-hot-pink hover:bg-hot-pink/10 grid place-items-center disabled:opacity-30 transition-colors"
                      aria-label="Remove segment"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-3 mt-3">
                <button
                  onClick={savePrizes}
                  disabled={savingPrizes}
                  className="px-5 py-2 rounded-full bg-sky-blue-light text-ink text-[0.85rem] font-medium disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-sm transition-all"
                >
                  {savingPrizes ? "Saving..." : "Save prizes"}
                </button>
                {prizeMsg && (
                  <p className={`text-[0.8rem] ${prizeMsg.startsWith("Failed") || prizeMsg === "Network error" ? "text-red-600" : "text-green-600"}`}>{prizeMsg}</p>
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-ink/[0.08] pt-6 mt-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h2 className="font-display text-[1.1rem] mb-1">🎄 Pressie Unwrapper (/pressies)</h2>
                <p className="text-[0.85rem] text-ink-soft">
                  {pressiesEnabled
                    ? "ON — page live, footer link shown, one unwrap per visitor per day"
                    : "OFF — /pressies rejects unwraps and the footer link hides"}
                </p>
              </div>
              <button
                onClick={togglePressies}
                className={`relative w-16 h-9 rounded-full transition-colors ${pressiesEnabled ? "bg-green-400" : "bg-ink/15"}`}
              >
                <span
                  className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow-sm transition-transform ${
                    pressiesEnabled ? "translate-x-7" : ""
                  }`}
                />
              </button>
            </div>
            <p className="text-[0.78rem] text-ink-soft mt-2">
              Uses the same prize table as the wheel (edited above). Prizes still require an account to claim.
            </p>
            {pressieMsg && <p className="text-[0.85rem] mt-3 text-red-600">{pressieMsg}</p>}
          </div>

          <div className="border-t border-ink/[0.08] pt-6 mt-6">
            <h2 className="font-display text-[1.1rem] mb-1">Website Theme</h2>
            <p className="text-[0.85rem] text-ink-soft mb-4">
              Applies to the public website instantly — the dashboard always stays on the default look.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-3xl">
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => switchTheme(t.key)}
                  disabled={savingTheme}
                  className={`text-left rounded-2xl border-2 p-4 transition-all ${
                    theme === t.key
                      ? "border-sky-blue-light bg-sky-blue-light/10 shadow-sm"
                      : "border-ink/10 bg-white hover:border-ink/25"
                  } disabled:opacity-60`}
                >
                  <div className="h-14 rounded-xl mb-3" style={{ background: t.swatch }} />
                  <div className="flex items-center justify-between">
                    <span className="text-[0.95rem] font-medium text-ink">
                      {t.icon} {t.name}
                    </span>
                    {theme === t.key && <span className="text-[0.75rem] font-medium text-sky-blue-light">Active</span>}
                  </div>
                  <div className="text-[0.78rem] text-ink-soft mt-0.5">{t.desc}</div>
                </button>
              ))}
            </div>
            <div className="mt-5 max-w-xl">
              <label className="block text-sm font-medium mb-1">Automatically switch back to Slime Studio after</label>
              <input
                type="date"
                value={siteSettings?.theme_end_date ? new Date(siteSettings.theme_end_date).toLocaleDateString("sv-SE") : ""}
                onChange={(e) => saveThemeEndDate(e.target.value)}
                className="px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
              />
              <p className="text-[0.78rem] text-ink-soft mt-1">
                The theme shows until the end of that day, then the site reverts to Slime Studio on its own. Leave blank to keep it until you change it manually.
              </p>
            </div>

            {themeMsg && (
              <p className={`text-[0.85rem] mt-3 ${themeMsg.startsWith("Failed") ? "text-red-600" : "text-green-600"}`}>{themeMsg}</p>
            )}
          </div>

          <div className="border-t border-ink/[0.08] pt-6 mt-6">
            <label className="block text-sm font-medium mb-2">Countdown Launch Date</label>
            <div className="flex gap-3 flex-wrap items-center">
              <input
                type="datetime-local"
                value={maintDate}
                onChange={(e) => setMaintDate(e.target.value)}
                className="px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
              />
              <button
                onClick={saveMaintDate}
                disabled={savingMaint}
                className="px-5 py-2.5 rounded-full bg-sky-blue-light text-ink text-[0.9rem] font-medium disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-sm transition-all"
              >
                {savingMaint ? "Saving..." : "Update Date"}
              </button>
            </div>
            <p className="text-[0.8rem] text-ink-soft mt-2">
              This date powers the countdown timer on the maintenance page.
            </p>
          </div>
        </div>
      )}

      {/* Bookings tab */}
      {tab === "bookings" && (
        <div className="space-y-6">
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <h2 className="font-display text-[1.1rem] mb-1">Price Per Person</h2>
            <p className="text-[0.85rem] text-ink-soft mb-4">Used to calculate booking totals on the public booking page.</p>
            <div className="flex items-center gap-3">
              <div className="flex items-center border-2 border-ink/15 rounded-xl px-4 py-2.5 w-40">
                <span className="text-ink-soft mr-1">£</span>
                <input type="number" step="0.50" min="0" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full outline-none text-sm" />
              </div>
              <button onClick={savePrice} disabled={savingPrice} className="px-6 py-2.5 rounded-full bg-sky-blue-light text-ink text-[0.9rem] font-medium disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-sm transition-all">
                {savingPrice ? "Saving..." : "Save Price"}
              </button>
            </div>
            {priceMsg && <p className={`text-[0.85rem] mt-3 ${priceMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>{priceMsg.text}</p>}
          </div>

          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <h2 className="font-display text-[1.1rem] mb-1">Time Slots &amp; Capacity</h2>
            <p className="text-[0.85rem] text-ink-soft mb-4">Configure available time slots, max people per slot, and daily booking limit.</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="md:col-span-1">
                <label className="block text-sm font-medium mb-2">Time Slots (one per line, 24h format)</label>
                <textarea
                  value={slotsText}
                  onChange={(e) => setSlotsText(e.target.value)}
                  rows={6}
                  placeholder={"10:00\n11:00\n12:00\n13:00\n14:00\n15:00"}
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light resize-none font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Max People Per Slot</label>
                <input
                  type="number" min="1" value={slotCapacity}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSlotCapacity(v === "" ? 0 : parseInt(v) || 0);
                  }}
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Max Daily Bookings <span className="text-ink-soft font-normal">(total people per day)</span></label>
                <input
                  type="number" min="1" value={maxDaily}
                  onChange={(e) => {
                    const v = e.target.value;
                    setMaxDaily(v === "" ? 0 : parseInt(v) || 0);
                  }}
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
              </div>
            </div>
            <div className="mt-5 flex items-center gap-4">
              <button onClick={saveSlotConfig} disabled={savingSlots} className="px-6 py-2.5 rounded-full bg-sky-blue-light text-ink text-[0.9rem] font-medium disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-sm transition-all">
                {savingSlots ? "Saving..." : "Save Settings"}
              </button>
              {slotsMsg && <p className={`text-[0.85rem] ${slotsMsg.includes("saved") ? "text-green-600" : "text-red-600"}`}>{slotsMsg}</p>}
            </div>
          </div>
        </div>
      )}

      {/* Payments tab */}
      {tab === "payments" && (
        <div className="space-y-6">
          {/* Payment Provider Selection */}
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-4 mb-4">
              <div>
                <h2 className="font-display text-[1.1rem] mb-1">Payment Provider</h2>
                <p className="text-[0.85rem] text-ink-soft">
                  {paymentProvider === "sumup"
                    ? "SumUp is active — all payments are processed via SumUp hosted checkout"
                    : "Stripe is active — all payments are processed via Stripe"}
                </p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  onClick={() => switchPaymentProvider("stripe")}
                  disabled={switchingProvider}
                  className={`px-5 py-2.5 rounded-full text-[0.85rem] font-medium transition-all ${
                    paymentProvider === "stripe"
                      ? "bg-[#635bff] text-white shadow-sm"
                      : "bg-ink/5 text-ink-soft hover:bg-ink/10"
                  }`}
                >
                  Stripe
                </button>
                <button
                  onClick={() => switchPaymentProvider("sumup")}
                  disabled={switchingProvider}
                  className={`px-5 py-2.5 rounded-full text-[0.85rem] font-medium transition-all ${
                    paymentProvider === "sumup"
                      ? "bg-[#1aada6] text-white shadow-sm"
                      : "bg-ink/5 text-ink-soft hover:bg-ink/10"
                  }`}
                >
                  SumUp
                </button>
              </div>
            </div>
            {providerMsg && (
              <div className="bg-sky-blue-light/20 rounded-xl p-4 text-[0.85rem] text-ink-soft">
                {providerMsg}
              </div>
            )}
            <div className="border-t border-ink/[0.08] pt-4 mt-4">
              <p className="text-[0.8rem] text-ink-soft">
                Switching takes effect immediately. Both booking and shop payments use the selected provider.
              </p>
            </div>
          </div>

          {/* Stripe Mode (only relevant when Stripe is active) */}
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-4 mb-4">
              <div>
                <h2 className="font-display text-[1.1rem] mb-1">Stripe Mode {paymentProvider !== "stripe" && <span className="text-ink-soft text-[0.8rem]">(inactive)</span>}</h2>
                <p className="text-[0.85rem] text-ink-soft">
                  {stripeConfigured
                    ? stripeMode === "live"
                      ? "LIVE — real payments are being processed"
                      : "TEST — sandbox mode, no real charges are made"
                    : "Not configured — add Stripe API keys to .env.local to enable payments"}
                </p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  onClick={() => switchStripeMode("test")}
                  disabled={switchingMode}
                  className={`px-5 py-2.5 rounded-full text-[0.85rem] font-medium transition-all ${
                    stripeMode === "test"
                      ? "bg-canary-yellow text-ink shadow-sm"
                      : "bg-ink/5 text-ink-soft hover:bg-ink/10"
                  }`}
                >
                  Test (Sandbox)
                </button>
                <button
                  onClick={() => switchStripeMode("live")}
                  disabled={switchingMode}
                  className={`px-5 py-2.5 rounded-full text-[0.85rem] font-medium transition-all ${
                    stripeMode === "live"
                      ? "bg-green-500 text-white shadow-sm"
                      : "bg-ink/5 text-ink-soft hover:bg-ink/10"
                  }`}
                >
                  Live
                </button>
              </div>
            </div>
            {stripeMsg && (
              <div className="bg-sky-blue-light/20 rounded-xl p-4 text-[0.85rem] text-ink-soft">
                {stripeMsg}
              </div>
            )}
            <div className="border-t border-ink/[0.08] pt-4 mt-4">
              <p className="text-[0.8rem] text-ink-soft">
                Both booking and subscription payments use the active mode. Switching takes effect immediately.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Loyalty tab */}
      {tab === "loyalty" && (
        <div className="space-y-6">
          {/* Enable/disable */}
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h2 className="font-display text-[1.1rem] mb-1">Loyalty Programme</h2>
                <p className="text-[0.85rem] text-ink-soft">
                  {siteSettings?.loyalty_enabled
                    ? "ON — customers earn stamps per booking and can check their card online"
                    : "OFF — loyalty page is hidden and stamps are not awarded"}
                </p>
              </div>
              <button
                onClick={toggleLoyalty}
                className={`relative w-16 h-9 rounded-full transition-colors ${siteSettings?.loyalty_enabled ? "bg-green-400" : "bg-ink/15"}`}
              >
                <span
                  className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow-sm transition-transform ${
                    siteSettings?.loyalty_enabled ? "translate-x-7" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Referral codes */}
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h2 className="font-display text-[1.1rem] mb-1">Referral Codes</h2>
                <p className="text-[0.85rem] text-ink-soft">
                  {(siteSettings?.referrals_enabled ?? true)
                    ? "ON — every new account gets a REF- code to share; referrers earn a stamp per use"
                    : "OFF — no new codes are issued and referrers stop earning stamps; existing codes still work as discounts"}
                </p>
              </div>
              <button
                onClick={toggleReferrals}
                className={`relative w-16 h-9 rounded-full transition-colors ${(siteSettings?.referrals_enabled ?? true) ? "bg-green-400" : "bg-ink/15"}`}
              >
                <span
                  className={`absolute top-1 left-1 w-7 h-7 rounded-full bg-white shadow-sm transition-transform ${
                    (siteSettings?.referrals_enabled ?? true) ? "translate-x-7" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Stamps per reward */}
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <h2 className="font-display text-[1.1rem] mb-1">Stamps Per Free Session</h2>
            <p className="text-[0.85rem] text-ink-soft mb-4">
              How many stamps a customer needs to collect before earning a free session.
            </p>
            <div className="flex items-center gap-3 flex-wrap">
              <input
                type="number"
                min="1"
                max="50"
                value={stampsPerReward}
                onChange={(e) => {
                  const v = e.target.value;
                  setStampsPerReward(v === "" ? 0 : parseInt(v) || 0);
                }}
                className="w-32 px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
              />
              <span className="text-[0.85rem] text-ink-soft">stamps = 1 free session</span>
              <button
                onClick={saveLoyaltySettings}
                disabled={savingLoyalty}
                className="px-6 py-2.5 rounded-full bg-sky-blue-light text-ink text-[0.9rem] font-medium disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-sm transition-all"
              >
                {savingLoyalty ? "Saving..." : "Save"}
              </button>
            </div>
            {loyaltyMsg && (
              <p className={`text-[0.85rem] mt-3 ${loyaltyMsg.includes("saved") ? "text-green-600" : "text-red-600"}`}>{loyaltyMsg}</p>
            )}
            <div className="mt-4 bg-sky-blue-light/10 rounded-xl p-4">
              <p className="text-[0.8rem] text-ink-soft">
                <strong>How it works:</strong> Each paid online booking awards 1 stamp. When a customer reaches {stampsPerReward || DEFAULT_STAMPS} stamps, they automatically earn a free session reward. Rewards can be redeemed from the admin loyalty dashboard.
              </p>
            </div>
          </div>

          {/* Quick link to loyalty dashboard */}
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <h2 className="font-display text-[1.1rem] mb-1">Manage Loyalty Cards</h2>
            <p className="text-[0.85rem] text-ink-soft mb-4">
              View all member cards, add/remove stamps, and redeem free session rewards.
            </p>
            <a
              href="/dashboard/loyalty"
              className="inline-block px-6 py-2.5 rounded-full bg-bright-lavender text-white text-[0.9rem] font-medium hover:opacity-90 transition-opacity"
            >
              Go to Loyalty Dashboard →
            </a>
          </div>
        </div>
      )}

      {/* Marketing & Ads tab */}
      {tab === "ads" && (
        <div className="space-y-6">
          <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
            <h2 className="font-display text-[1.1rem] mb-1">Marketing & Ad Tracking</h2>
            <p className="text-[0.85rem] text-ink-soft mb-6">Connect ad platform pixels to track conversions and retarget visitors. Pixels only load when enabled.</p>
            <div className="space-y-6">
              {/* Facebook Pixel */}
              <div className="border-2 border-ink/10 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div>
                      <span className="font-medium text-[0.95rem]">Facebook / Meta Pixel</span>
                      <p className="text-[0.8rem] text-ink-soft mt-0.5">Track Meta ad conversions and build audiences</p>
                    </div>
                    <button type="button" onClick={() => setOpenGuide(openGuide === "fb" ? null : "fb")} className="w-5 h-5 rounded-full bg-ink/10 text-ink/50 text-xs font-bold flex items-center justify-center hover:bg-ink/20 transition-colors">?</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFbPixelEnabled(!fbPixelEnabled)}
                    className={`relative w-12 h-7 rounded-full transition-colors ${fbPixelEnabled ? "bg-green-500" : "bg-ink/20"}`}
                  >
                    <span className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${fbPixelEnabled ? "translate-x-5" : ""}`} />
                  </button>
                </div>
                {openGuide === "fb" && (
                  <div className="mb-3 bg-sky-blue-light/5 border border-sky-blue-light/20 rounded-lg p-3 text-[0.8rem] text-ink-soft space-y-1">
                    <p><strong>Where to find your Meta Pixel ID:</strong></p>
                    <p>1. Go to <a href="https://www.facebook.com/events_manager" target="_blank" rel="noopener noreferrer" className="text-sky-blue-light underline">Meta Events Manager</a></p>
                    <p>2. Navigate to <strong>Data Sources</strong> → <strong>Web</strong></p>
                    <p>3. Select your pixel (or create one via <strong>Connect Data Sources</strong> → <strong>Web</strong>)</p>
                    <p>4. Click <strong>Settings</strong> tab — your Pixel ID is the 15–16 digit number at the top</p>
                  </div>
                )}
                <input
                  type="text" value={fbPixelId}
                  onChange={(e) => setFbPixelId(e.target.value)}
                  placeholder="e.g. 123456789012345"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light font-mono"
                />
              </div>

              {/* Google Analytics */}
              <div className="border-2 border-ink/10 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div>
                      <span className="font-medium text-[0.95rem]">Google Analytics 4</span>
                      <p className="text-[0.8rem] text-ink-soft mt-0.5">Measurement ID (G-XXXXXXXXXX)</p>
                    </div>
                    <button type="button" onClick={() => setOpenGuide(openGuide === "ga" ? null : "ga")} className="w-5 h-5 rounded-full bg-ink/10 text-ink/50 text-xs font-bold flex items-center justify-center hover:bg-ink/20 transition-colors">?</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGaEnabled(!gaEnabled)}
                    className={`relative w-12 h-7 rounded-full transition-colors ${gaEnabled ? "bg-green-500" : "bg-ink/20"}`}
                  >
                    <span className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${gaEnabled ? "translate-x-5" : ""}`} />
                  </button>
                </div>
                {openGuide === "ga" && (
                  <div className="mb-3 bg-sky-blue-light/5 border border-sky-blue-light/20 rounded-lg p-3 text-[0.8rem] text-ink-soft space-y-1">
                    <p><strong>Where to find your GA4 Measurement ID:</strong></p>
                    <p>1. Go to <a href="https://analytics.google.com" target="_blank" rel="noopener noreferrer" className="text-sky-blue-light underline">Google Analytics</a></p>
                    <p>2. Click <strong>Admin</strong> (gear icon, bottom left)</p>
                    <p>3. Under <strong>Property</strong>, click <strong>Data Streams</strong></p>
                    <p>4. Click your web stream (or create one)</p>
                    <p>5. Your <strong>Measurement ID</strong> is shown at the top right (format: G-XXXXXXXXXX)</p>
                  </div>
                )}
                <input
                  type="text" value={gaMeasurementId}
                  onChange={(e) => setGaMeasurementId(e.target.value)}
                  placeholder="G-XXXXXXXXXX"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light font-mono"
                />
              </div>

              {/* TikTok Pixel */}
              <div className="border-2 border-ink/10 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div>
                      <span className="font-medium text-[0.95rem]">TikTok Pixel</span>
                      <p className="text-[0.8rem] text-ink-soft mt-0.5">Track TikTok ad conversions</p>
                    </div>
                    <button type="button" onClick={() => setOpenGuide(openGuide === "tiktok" ? null : "tiktok")} className="w-5 h-5 rounded-full bg-ink/10 text-ink/50 text-xs font-bold flex items-center justify-center hover:bg-ink/20 transition-colors">?</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTiktokPixelEnabled(!tiktokPixelEnabled)}
                    className={`relative w-12 h-7 rounded-full transition-colors ${tiktokPixelEnabled ? "bg-green-500" : "bg-ink/20"}`}
                  >
                    <span className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${tiktokPixelEnabled ? "translate-x-5" : ""}`} />
                  </button>
                </div>
                {openGuide === "tiktok" && (
                  <div className="mb-3 bg-sky-blue-light/5 border border-sky-blue-light/20 rounded-lg p-3 text-[0.8rem] text-ink-soft space-y-1">
                    <p><strong>Where to find your TikTok Pixel ID:</strong></p>
                    <p>1. Go to <a href="https://ads.tiktok.com" target="_blank" rel="noopener noreferrer" className="text-sky-blue-light underline">TikTok Ads Manager</a></p>
                    <p>2. Click <strong>Assets</strong> → <strong>Events</strong> in the sidebar</p>
                    <p>3. Click <strong>Web Events</strong> and select <strong>+ Create Pixel</strong> (or select existing)</p>
                    <p>4. Choose <strong>Manual Install</strong> — your Pixel ID is shown (format: C4XXXXXXXXXXXXXX)</p>
                  </div>
                )}
                <input
                  type="text" value={tiktokPixelId}
                  onChange={(e) => setTiktokPixelId(e.target.value)}
                  placeholder="e.g. C4XXXXXXXXXXXXXX"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light font-mono"
                />
              </div>

              {/* Google Ads */}
              <div className="border-2 border-ink/10 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div>
                      <span className="font-medium text-[0.95rem]">Google Ads</span>
                      <p className="text-[0.8rem] text-ink-soft mt-0.5">Conversion ID (AW-XXXXXXXXX)</p>
                    </div>
                    <button type="button" onClick={() => setOpenGuide(openGuide === "gads" ? null : "gads")} className="w-5 h-5 rounded-full bg-ink/10 text-ink/50 text-xs font-bold flex items-center justify-center hover:bg-ink/20 transition-colors">?</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGoogleAdsEnabled(!googleAdsEnabled)}
                    className={`relative w-12 h-7 rounded-full transition-colors ${googleAdsEnabled ? "bg-green-500" : "bg-ink/20"}`}
                  >
                    <span className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${googleAdsEnabled ? "translate-x-5" : ""}`} />
                  </button>
                </div>
                {openGuide === "gads" && (
                  <div className="mb-3 bg-sky-blue-light/5 border border-sky-blue-light/20 rounded-lg p-3 text-[0.8rem] text-ink-soft space-y-1">
                    <p><strong>Where to find your Google Ads Conversion ID:</strong></p>
                    <p>1. Go to <a href="https://ads.google.com" target="_blank" rel="noopener noreferrer" className="text-sky-blue-light underline">Google Ads</a></p>
                    <p>2. Click <strong>Goals</strong> → <strong>Conversions</strong> in the top menu</p>
                    <p>3. Click <strong>+ New conversion action</strong> → <strong>Website</strong></p>
                    <p>4. After setup, click <strong>Tag setup</strong> → <strong>Use Google Tag Manager</strong></p>
                    <p>5. Your <strong>Conversion ID</strong> is shown (format: AW-XXXXXXXXX)</p>
                  </div>
                )}
                <input
                  type="text" value={googleAdsId}
                  onChange={(e) => setGoogleAdsId(e.target.value)}
                  placeholder="AW-XXXXXXXXX"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light font-mono"
                />
              </div>

              {/* Snapchat Pixel */}
              <div className="border-2 border-ink/10 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div>
                      <span className="font-medium text-[0.95rem]">Snapchat Pixel</span>
                      <p className="text-[0.8rem] text-ink-soft mt-0.5">Track Snapchat ad conversions</p>
                    </div>
                    <button type="button" onClick={() => setOpenGuide(openGuide === "snap" ? null : "snap")} className="w-5 h-5 rounded-full bg-ink/10 text-ink/50 text-xs font-bold flex items-center justify-center hover:bg-ink/20 transition-colors">?</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSnapchatPixelEnabled(!snapchatPixelEnabled)}
                    className={`relative w-12 h-7 rounded-full transition-colors ${snapchatPixelEnabled ? "bg-green-500" : "bg-ink/20"}`}
                  >
                    <span className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${snapchatPixelEnabled ? "translate-x-5" : ""}`} />
                  </button>
                </div>
                {openGuide === "snap" && (
                  <div className="mb-3 bg-sky-blue-light/5 border border-sky-blue-light/20 rounded-lg p-3 text-[0.8rem] text-ink-soft space-y-1">
                    <p><strong>Where to find your Snapchat Pixel ID:</strong></p>
                    <p>1. Go to <a href="https://ads.snapchat.com" target="_blank" rel="noopener noreferrer" className="text-sky-blue-light underline">Snapchat Ads Manager</a></p>
                    <p>2. Click <strong>Events Manager</strong> in the sidebar</p>
                    <p>3. Select <strong>Create Pixel</strong> (or select existing)</p>
                    <p>4. Choose <strong>Manual Install</strong> — your Pixel ID is the UUID shown (format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)</p>
                  </div>
                )}
                <input
                  type="text" value={snapchatPixelId}
                  onChange={(e) => setSnapchatPixelId(e.target.value)}
                  placeholder="e.g. xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light font-mono"
                />
              </div>
            </div>
            <div className="mt-6 flex items-center gap-4">
              <button onClick={saveAds} disabled={savingAds} className="px-6 py-2.5 rounded-full bg-sky-blue-light text-ink text-[0.9rem] font-medium disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-sm transition-all">
                {savingAds ? "Saving..." : "Save"}
              </button>
              {adsMsg && <p className={`text-[0.85rem] ${adsMsg.includes("saved") ? "text-green-600" : "text-red-600"}`}>{adsMsg}</p>}
            </div>
          </div>
          <div className="bg-sky-blue-light/5 border border-sky-blue-light/20 rounded-xl p-4">
            <p className="text-[0.8rem] text-ink-soft">
              <strong>How it works:</strong> When enabled, tracking pixels are injected into the page on every page load. Conversion events (Purchase, AddToCart, InitiateCheckout) are automatically fired when customers complete bookings or shop orders. PageView is tracked automatically on navigation.
            </p>
          </div>
        </div>
      )}

      {/* Admins tab */}
      {tab === "admins" && (
        <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
          <h2 className="font-display text-[1.1rem] mb-1">Admin Accounts</h2>
          <p className="text-[0.85rem] text-ink-soft mb-6">Who can log in to this dashboard at /admin.</p>

          <div className="space-y-3 mb-8">
            {adminList.map((a) => (
              <div key={a.id} className="flex items-center justify-between flex-wrap gap-3 rounded-xl border border-ink/[0.08] px-4 py-3">
                <div>
                  <div className="font-medium text-[0.95rem]">{a.display_name}</div>
                  <div className="text-[0.8rem] text-ink-soft">@{a.username}</div>
                </div>
                <div className="flex items-center gap-2">
                  {resetPwFor === a.id ? (
                    <>
                      <input
                        type="password" value={resetPw} onChange={(e) => setResetPw(e.target.value)}
                        placeholder="New password (8+ chars)"
                        className="px-3 py-2 border-2 border-ink/15 rounded-lg text-sm w-52 focus:outline-none focus:border-sky-blue-light"
                      />
                      <button onClick={() => saveResetPw(a.id)} className="px-3 py-2 rounded-lg bg-sky-blue-light text-ink text-[0.8rem] font-medium">Save</button>
                      <button onClick={() => { setResetPwFor(null); setResetPw(""); }} className="px-3 py-2 rounded-lg bg-ink/5 text-ink-soft text-[0.8rem]">Cancel</button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => { setResetPwFor(a.id); setResetPw(""); }} className="px-3 py-1.5 rounded-lg bg-sky-blue-light/30 text-ink text-[0.8rem] hover:bg-sky-blue-light/50 transition-colors">
                        Reset password
                      </button>
                      <button onClick={() => removeAdmin(a.id, a.username)} className="px-3 py-1.5 rounded-lg bg-red-100 text-red-700 text-[0.8rem] hover:bg-red-200 transition-colors">
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {adminList.length === 0 && (
              <p className="text-[0.85rem] text-ink-soft py-4 text-center">No admin accounts found.</p>
            )}
          </div>

          <div className="border-t border-ink/[0.08] pt-6">
            <h3 className="font-display text-[0.95rem] mb-4">Add an admin</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Username</label>
                <input
                  type="text" value={newAdminUser} onChange={(e) => setNewAdminUser(e.target.value)}
                  placeholder="e.g. sarah"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Display name</label>
                <input
                  type="text" value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="e.g. Sarah"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Password</label>
                <input
                  type="password" value={newAdminPass} onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="8+ characters"
                  className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-sm focus:outline-none focus:border-sky-blue-light"
                />
              </div>
            </div>
            <div className="mt-5 flex items-center gap-4">
              <button onClick={addAdmin} disabled={savingAdmin} className="px-6 py-2.5 rounded-full bg-sky-blue-light text-ink text-[0.9rem] font-medium disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-sm transition-all">
                {savingAdmin ? "Adding..." : "Add Admin"}
              </button>
              {adminMsg && <p className={`text-[0.85rem] ${adminMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>{adminMsg.text}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
