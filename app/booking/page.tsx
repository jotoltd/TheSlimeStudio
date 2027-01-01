"use client";

import { useCallback, useEffect, useMemo, useRef, useState, Suspense, lazy } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Testimonials from "@/components/Testimonials";
import PageSkeleton from "@/components/PageSkeleton";
import Calendar from "@/components/Calendar";
import PaymentBadges from "@/components/PaymentBadges";
import { supabase, TIME_SLOTS as DEFAULT_SLOTS, SLOT_CAPACITY as DEFAULT_CAP, PRICE_PER_PERSON, MAX_DAILY_BOOKINGS as DEFAULT_MAX, STUDIO_MAPS_URL, PARKING_NOTE, GOOGLE_REVIEWS_URL } from "@/lib/supabase";
import type { BookingSettings, OpeningHour, DateOverride } from "@/lib/supabase";
import { useContent } from "@/lib/useContent";
import { localISODate } from "@/lib/time-slots";
import { trackPurchase, trackInitiateCheckout, getMetaCookies, getAdSource, setAdSource, getGclid } from "@/lib/ad-tracking";
import {
  SESSION_TYPES,
  SESSION_LABELS,
  SESSION_MINUTES,
  sessionPricePerPerson,
  sessionParticipantLabel,
  type SessionType,
} from "@/lib/session-types";

const InlinePayment = lazy(() => import("@/components/InlinePayment"));

function todayISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().split("T")[0];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Common email-domain typos → the address the customer almost certainly
// meant. Checked on blur so a "Did you mean…?" nudge can fix it pre-payment.
const DOMAIN_FIXES: Record<string, string> = {
  "gmial.com": "gmail.com", "gmal.com": "gmail.com", "gmail.co": "gmail.com",
  "gmail.con": "gmail.com", "gmail.comm": "gmail.com", "gamil.com": "gmail.com",
  "hotmial.com": "hotmail.com", "hotmal.com": "hotmail.com", "hotmali.com": "hotmail.com",
  "hotmil.com": "hotmail.com", "hotmaill.com": "hotmail.com",
  "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yhaoo.com": "yahoo.com",
  "outlok.com": "outlook.com", "outloo.com": "outlook.com", "outloook.com": "outlook.com",
  "iclod.com": "icloud.com", "icluod.com": "icloud.com",
};

type EventInfo = {
  id: string;
  title: string;
  slug: string;
  category: string;
  image_url: string | null;
  price: number;
  pricing_model: string;
  duration_minutes: number;
  is_active: boolean;
};

type EventInstance = {
  id: string;
  date: string;
  start_time: string;
  capacity: number;
  event: EventInfo | null;
};

type DayEvent = {
  event_id: string;
  event_slug: string;
  instance_id: string;
  title: string;
  category: string;
  image_url: string | null;
  start_time: string;
  duration_minutes: number;
  price: number;
  pricing_model: string;
  spots_remaining: number;
  capacity: number;
};

function BookingPageInner() {
  const { content: c } = useContent();
  // /go is the hidden ad-landing route — same booking flow minus nav/footer,
  // and any booking through it is provably ad-channel.
  const isAdLanding = usePathname() === "/go";
  const [date, setDate] = useState(todayISO());
  const [timeSlot, setTimeSlot] = useState<string>("");
  const [people, setPeople] = useState(1);
  const [remaining, setRemaining] = useState<Record<string, number>>({});
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "error" | "paid" | "cancelled" | "payment" | "confirming">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [publishableKey, setPublishableKey] = useState("");
  const [paymentIntentId, setPaymentIntentId] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [blockedDates, setBlockedDates] = useState<string[]>([]);
  const [eventDates, setEventDates] = useState<string[]>([]);
  const [dayEvents, setDayEvents] = useState<DayEvent[]>([]);
  const [pricePerPerson, setPricePerPerson] = useState(PRICE_PER_PERSON);
  const [timeSlots, setTimeSlots] = useState<string[]>(DEFAULT_SLOTS);
  const [slotCapacity, setSlotCapacity] = useState(DEFAULT_CAP);
  const [maxDaily, setMaxDaily] = useState(DEFAULT_MAX);
  const [openingHours, setOpeningHours] = useState<OpeningHour[]>([]);
  const [hoursLoaded, setHoursLoaded] = useState(false);
  const [dateOverrides, setDateOverrides] = useState<DateOverride[]>([]);
  const [globalSlots, setGlobalSlots] = useState<string[]>(DEFAULT_SLOTS);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true);
  const [paymentProvider, setPaymentProvider] = useState<"stripe" | "sumup">("stripe");
  const [customerSignedIn, setCustomerSignedIn] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState<{ code: string; discountAmount: number; finalAmount: number } | null>(null);
  const [discountChecking, setDiscountChecking] = useState(false);
  const [discountError, setDiscountError] = useState("");
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [termsPreAgreed, setTermsPreAgreed] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [showDiscountField, setShowDiscountField] = useState(false);
  const [showGiftCardField, setShowGiftCardField] = useState(false);
  const [showWhatToExpect, setShowWhatToExpect] = useState(false);
  const [giftCardCode, setGiftCardCode] = useState("");
  const [giftCardBalance, setGiftCardBalance] = useState<number | null>(null);
  const [giftCardChecking, setGiftCardChecking] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<DayEvent | null>(null);
  const [selectedSession, setSelectedSession] = useState<string>("slime"); // "slime" or event instance id
  const [sessionType, setSessionType] = useState<SessionType>("slime");
  const [evtQty, setEvtQty] = useState(1);
  const [evtName, setEvtName] = useState("");
  const [evtEmail, setEvtEmail] = useState("");
  const [evtPhone, setEvtPhone] = useState("");
  const [evtBooking, setEvtBooking] = useState(false);
  const [evtMsg, setEvtMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [giftCardError, setGiftCardError] = useState("");
  const [showWaitlist, setShowWaitlist] = useState(false);
  const [wlSlot, setWlSlot] = useState("");
  const [wlPeople, setWlPeople] = useState(1);
  const [wlSending, setWlSending] = useState(false);
  const [wlMsg, setWlMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Mount-time snapshot: the payment-redirect handler below runs once on load
  // and uses these values as fallbacks when the API doesn't echo them back.
  const mount = useRef({ date, email, people, timeSlot, finalPrice: people * pricePerPerson }).current;

  // One id per booking attempt — retries/double-submits reuse it so the
  // server can dedupe (mainly matters for free bookings, which have no
  // payment intent to key idempotency on).
  const bookingRef = useRef(
    `bk_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  ).current;

  // The booking card switches between full-height views (form → payment →
  // confirmation); scroll it into view whenever the view changes so mobile
  // users aren't left staring at a blank area.
  const cardSectionRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (status === "payment" || status === "confirming" || status === "paid" || status === "cancelled") {
      // Instant jump for post-payment states — a smooth scroll after a
      // redirect can land mid-animation and look broken.
      cardSectionRef.current?.scrollIntoView({ behavior: status === "payment" ? "smooth" : "auto", block: "start" });
    }
  }, [status]);

  useEffect(() => {
    // Auto-apply referral code from tracking link
    if (typeof window !== "undefined") {
      // Always land at the top — after a payment redirect the browser can
      // restore a stale scroll position and leave the confirmation below
      // the fold.
      window.scrollTo(0, 0);
      const refCode = localStorage.getItem("refCode");
      if (refCode) {
        setDiscountCode(refCode);
        setShowDiscountField(true);
        localStorage.removeItem("refCode");
      }
      // Capture ad attribution from URL (fbclid = Meta click, gclid = Google ad, utm_source)
      const params = new URLSearchParams(window.location.search);
      const fbclid = params.get("fbclid");
      const gclid = params.get("gclid");
      const utmSource = params.get("utm_source");
      const utmMedium = (params.get("utm_medium") || "").toLowerCase();
      const utmCampaign = params.get("utm_campaign");
      const utmContent = params.get("utm_content");
      if (fbclid || gclid || utmSource) {
        const adParts: string[] = [];
        // fbclid fires on EVERY click out of FB/IG — organic posts and bio
        // links included — so it only counts as a paid ad when the click also
        // carries a paid signal (utm_medium=paid/cpc, or a campaign stamped by
        // the ad's URL tags). Otherwise it's organic social, not ad spend.
        const metaPaid =
          /^(paid|cpc|ppc|paid[-_]?social)$/.test(utmMedium) ||
          (!!utmCampaign && !/link_?in_?bio/i.test(utmContent || ""));
        if (fbclid) adParts.push(metaPaid ? "Facebook/Instagram Ad" : "Facebook/Instagram");
        if (gclid) adParts.push("Google Ad");
        if (utmSource) adParts.push(`utm:${utmSource}${utmMedium ? `:${utmMedium}` : ""}${utmCampaign ? `/${utmCampaign}` : ""}${utmContent ? ` > ${utmContent}` : ""}`);
        setAdSource(`[Ad: ${adParts.join(", ")}]`, gclid);
        // Clean up URL so the ad params don't persist across navigation
        const url = new URL(window.location.href);
        url.searchParams.delete("fbclid");
        url.searchParams.delete("gclid");
        url.searchParams.delete("utm_source");
        url.searchParams.delete("utm_medium");
        url.searchParams.delete("utm_campaign");
        url.searchParams.delete("utm_term");
        url.searchParams.delete("utm_content");
        url.searchParams.delete("gad_source");
        window.history.replaceState({}, "", url.toString());
      }
      // Deep links like /booking?session=squishy preselect the experience —
      // used by the /slime-making and /squishy-making landing pages.
      const sessionParam = params.get("session");
      if (sessionParam === "slime" || sessionParam === "squishy" || sessionParam === "combo") {
        setSessionType(sessionParam);
      }
      // On the /go ad-landing page a bare visit is still provably ad-channel
      // (ad click or shared link — the page is otherwise undiscoverable), so
      // stamp a tracked-link source when no click id/utm came through.
      if (isAdLanding && !getAdSource()) setAdSource("[Ad: utm:ad-landing]");
    }
  }, [isAdLanding]);

  useEffect(() => {
    // Prefill form if customer is signed in
    fetch("/api/account/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.authenticated) {
          setCustomerSignedIn(true);
          setName(data.name || "");
          setEmail(data.email || "");
          setPhone(data.phone || "");
          if (data.termsAgreed) {
            setTermsAgreed(true);
            setTermsPreAgreed(true);
          }
        }
      })
      .catch(() => {});

    supabase.from("booking_settings").select("*").eq("id", 1).single().then(({ data }) => {
      if (data) {
        const s = data as BookingSettings;
        setPricePerPerson(s.price_per_person);
        if (s.time_slots && s.time_slots.length > 0) { setTimeSlots(s.time_slots); setGlobalSlots(s.time_slots); }
        if (s.slot_capacity) setSlotCapacity(s.slot_capacity);
        if (s.max_daily_bookings) setMaxDaily(s.max_daily_bookings);
      }
    });
    fetch("/api/blocked-dates").then(r => r.json()).then(d => {
      if (d.blockedDates) setBlockedDates(d.blockedDates.map((b: { date: string }) => b.date));
    }).catch(() => {});
    // Fetch upcoming event dates directly from supabase
    const today = localISODate();
    supabase.from("special_event_instances")
      .select("date, status")
      .eq("status", "open")
      .gte("date", today)
      .then(({ data: instData }) => {
        if (instData) {
          const dates = new Set<string>();
          instData.forEach((inst: { date: string }) => dates.add(inst.date));
          setEventDates(Array.from(dates));
        }
      });
    fetch("/api/opening-hours", { cache: "no-store" }).then(r => r.json()).then(d => {
      if (d.weekly) setOpeningHours(d.weekly);
      if (d.overrides) setDateOverrides(d.overrides);
    }).catch(() => {}).finally(() => setHoursLoaded(true));
    supabase.from("site_settings").select("loyalty_enabled, payment_provider").eq("id", 1).single().then(({ data }) => {
      if (data) {
        setLoyaltyEnabled(!!data.loyalty_enabled);
        if (data.payment_provider) setPaymentProvider(data.payment_provider as "stripe" | "sumup");
      }
    });

    // Handle SumUp redirect back after payment
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const sumupStatus = params.get("sumup_status");
      const sumupRef = params.get("ref");
      if (sumupStatus === "paid" && sumupRef) {
        const stored = localStorage.getItem("sumupBookingDetails");
        // Unguarded JSON.parse here killed the whole confirmation flow when
        // the stored blob was corrupt — fall back to an empty object instead.
        let fallback: Record<string, unknown> = {};
        try {
          fallback = stored ? JSON.parse(stored) : {};
        } catch {}
        fetch("/api/sumup-confirm-booking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            checkoutRef: sumupRef,
            name: fallback.name,
            email: fallback.email,
            phone: fallback.phone,
            date: fallback.date,
            timeSlot: fallback.timeSlot,
            people: fallback.people,
            totalPrice: fallback.totalPrice,
            discountCode: fallback.discountCode,
            giftCardCode: fallback.giftCardCode,
            giftCardAmount: fallback.giftCardAmount,
            gclid: getGclid(),
            sessionType: fallback.sessionType || undefined,
          }),
        }).then((res) => res.json()).then((data) => {
          if (data.success) {
            setBookingId(data.bookingId);
            setName(data.name || "");
            setEmail(data.email || "");
            setDate(data.date || mount.date);
            setTimeSlot(data.timeSlot || mount.timeSlot);
            setPeople(data.people || mount.people);
            setStatus("paid");
            trackPurchase(Number(data.totalPrice || 0), "GBP", sumupRef, data.email);
          } else {
            setErrorMsg(data.error || "Payment verification failed.");
            setStatus("error");
          }
        }).catch(() => {
          setErrorMsg("Payment verification failed.");
          setStatus("error");
        }).finally(() => {
          localStorage.removeItem("sumupBookingDetails");
          const url = new URL(window.location.href);
          url.searchParams.delete("sumup_status");
          url.searchParams.delete("ref");
          window.history.replaceState({}, "", url.toString());
        });
      }
    }

    // Handle Stripe 3D Secure redirect: if redirected back with payment_intent param,
    // the payment may have succeeded but onSuccess never fired. Confirm booking directly.
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const piId = params.get("payment_intent");
      const redirectStatus = params.get("redirect_status");
      if (piId && redirectStatus === "succeeded") {
        // Call confirm-booking with just the paymentIntentId — the API can read
        // booking details from Stripe metadata
        fetch("/api/confirm-booking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentIntentId: piId, fromRedirect: true }),
        }).then((res) => res.json()).then((data) => {
          if (data.bookingId) setBookingId(data.bookingId);
          if (data.totalPrice != null && !isNaN(Number(data.totalPrice))) {
            trackPurchase(Number(data.totalPrice), "GBP", piId, data.email || mount.email || undefined);
          } else {
            trackPurchase(mount.finalPrice, "GBP", piId, mount.email || undefined);
          }
          if (data.overCapacity) {
            setErrorMsg("Your payment went through and your booking is saved, but this slot is now over capacity. We'll be in touch shortly to confirm or arrange an alternative.");
          }
        }).catch(() => {
          // The Stripe webhook creates the booking if this request never lands.
          trackPurchase(mount.finalPrice, "GBP", piId, mount.email || undefined);
        }).finally(() => {
          setStatus("paid");
          // Clean up URL
          const url = new URL(window.location.href);
          url.searchParams.delete("payment_intent");
          url.searchParams.delete("payment_intent_client_secret");
          url.searchParams.delete("redirect_status");
          window.history.replaceState({}, "", url.toString());
        });
      } else if (piId && redirectStatus === "failed") {
        setStatus("cancelled");
        const url = new URL(window.location.href);
        url.searchParams.delete("payment_intent");
        url.searchParams.delete("payment_intent_client_secret");
        url.searchParams.delete("redirect_status");
        window.history.replaceState({}, "", url.toString());
      }
    }
  }, [mount]);

  // Compute which time slots are available for a given date
  const getSlotsForDate = useCallback((forDate: string): { slots: string[]; isOpen: boolean } => {
    // Check date override first
    const override = dateOverrides.find((o) => o.date === forDate);
    if (override) {
      return { slots: override.is_open ? override.time_slots : [], isOpen: override.is_open };
    }
    // Check weekly schedule
    const dow = new Date(forDate + "T00:00:00").getDay();
    const weekly = openingHours.find((w) => w.day_of_week === dow);
    if (weekly) {
      return { slots: weekly.is_open ? weekly.time_slots : [], isOpen: weekly.is_open };
    }
    // Fall back to global time slots from settings
    return { slots: globalSlots, isOpen: true };
  }, [dateOverrides, openingHours, globalSlots]);

  const loadAvailability = useCallback(async (forDate: string) => {
    setLoadingSlots(true);
    const availRes = await fetch(`/api/availability?date=${forDate}`).then((r) => r.json()).catch(() => ({}));
    const used: Record<string, number> = availRes.slotUsed || {};
    const currentSlots = getSlotsForDate(forDate).slots;
    const rem: Record<string, number> = {};
    currentSlots.forEach((slot) => {
      rem[slot] = Math.max(0, slotCapacity - (used[slot] || 0));
    });
    setRemaining(rem);
    setLoadingSlots(false);

    // Fetch events for this date — aggregate endpoint returns instances with
    // their event details and paid booking counts (no attendee PII exposed).
    try {
      const res = await fetch(`/api/event-instances?date=${forDate}`);
      const { instances } = await res.json();
      const typedInstances = (instances || []) as (EventInstance & { booked_count?: number })[];

      const dayEvts: DayEvent[] = [];
      typedInstances.forEach((inst) => {
        if (inst.event && inst.event.is_active) {
          const bookedCount = inst.booked_count || 0;
          dayEvts.push({
            event_id: inst.event.id,
            event_slug: inst.event.slug,
            instance_id: inst.id,
            title: inst.event.title,
            category: inst.event.category,
            image_url: inst.event.image_url,
            start_time: inst.start_time,
            duration_minutes: inst.event.duration_minutes,
            price: inst.event.price,
            pricing_model: inst.event.pricing_model,
            spots_remaining: inst.capacity - bookedCount,
            capacity: inst.capacity,
          });
        }
      });
      dayEvts.sort((a, b) => a.start_time.localeCompare(b.start_time));
      setDayEvents(dayEvts);
    } catch {
      setDayEvents([]);
    }
  }, [getSlotsForDate, slotCapacity]);

  // Get closed dates for calendar (dates with no override and weekly schedule says closed)
  function getClosedDates(): string[] {
    const closed: string[] = [];
    // Only compute if we have opening hours set
    if (openingHours.length === 0) return closed;
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    for (let i = 0; i < 365; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const iso = d.toISOString().split("T")[0];
      // Skip if there's a date override for this date (override takes priority)
      const ov = dateOverrides.find((o) => o.date === iso);
      if (ov) continue;
      // Skip if blocked — blocked dates already in the list, no need to duplicate
      if (blockedDates.includes(iso)) continue;
      // An open event makes an otherwise closed date bookable.
      if (eventDates.includes(iso)) continue;
      const dow = d.getDay();
      const weekly = openingHours.find((w) => w.day_of_week === dow);
      if (weekly && (!weekly.is_open || (weekly.time_slots || []).length === 0)) closed.push(iso);
    }
    return closed;
  }

  // Dates the admin explicitly closed via a date override (is_open=false, or
  // open with no slots). getClosedDates() skips every overridden date, so
  // without this they'd render as normal bookable days and only reveal
  // "We're closed" after the customer picks them.
  function getClosedOverrideDates(): string[] {
    return dateOverrides
      .filter((o) => !o.is_open || (o.time_slots || []).length === 0)
      .map((o) => o.date);
  }

  useEffect(() => {
    const { slots } = getSlotsForDate(date);
    setTimeSlots(slots);
    // Always load availability: an event can make a normally closed date bookable.
    // loadAvailability handles an empty regular-slot list and still loads events.
    loadAvailability(date);
    setTimeSlot("");
  }, [date, getSlotsForDate, loadAvailability]);


  function isSlotInPast(slot: string, forDate: string) {
    const now = new Date();
    const [h, m] = slot.split(":").map(Number);
    const slotTime = new Date(forDate + "T00:00:00");
    slotTime.setHours(h, m, 0, 0);
    return slotTime.getTime() < now.getTime();
  }

  // "Next available" suggestion — when the picked day has nothing bookable
  // (closed, fully booked, or all slots past), scan forward through open
  // days and offer the first with a free slot, so customers don't bounce.
  const [nextAvailable, setNextAvailable] = useState<string | null>(null);
  const [scanState, setScanState] = useState<"idle" | "scanning" | "done">("idle");
  const scannedFromRef = useRef<string | null>(null);

  const selectedDayEmpty =
    !loadingSlots &&
    dayEvents.length === 0 &&
    timeSlots.every((s) => (remaining[s] ?? 0) === 0 || isSlotInPast(s, date));

  // Email typo guard — a confirmation email to a misspelled domain is the
  // #1 silent booking killer, so catch it before payment.
  const emailInvalid = emailTouched && email.trim() !== "" && !EMAIL_RE.test(email.trim());
  const emailSuggestion = (() => {
    const e = email.trim().toLowerCase();
    const at = e.lastIndexOf("@");
    if (at < 0) return null;
    const fix = DOMAIN_FIXES[e.slice(at + 1)];
    return fix ? `${e.slice(0, at + 1)}${fix}` : null;
  })();

  useEffect(() => {
    if (!hoursLoaded || !selectedDayEmpty) { setScanState("idle"); return; }
    if (scannedFromRef.current === date) return;
    scannedFromRef.current = date;
    setScanState("scanning");
    let cancelled = false;
    (async () => {
      const today = new Date();
      today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
      const candidates: string[] = [];
      for (let i = 1; i <= 21 && candidates.length < 12; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() + i);
        const iso = d.toISOString().split("T")[0];
        if (blockedDates.includes(iso)) continue;
        const { slots, isOpen } = getSlotsForDate(iso);
        if (isOpen && slots.length > 0) candidates.push(iso);
      }
      for (const iso of candidates) {
        if (cancelled) return;
        const avail = await fetch(`/api/availability?date=${iso}`).then((r) => r.json()).catch(() => ({}));
        const used = avail.slotUsed || {};
        const hasSpot = getSlotsForDate(iso).slots.some((s) => slotCapacity - (used[s] || 0) > 0);
        if (hasSpot) {
          if (!cancelled) { setNextAvailable(iso); setScanState("done"); }
          return;
        }
      }
      if (!cancelled) { setNextAvailable(null); setScanState("done"); }
    })();
    return () => { cancelled = true; };
  }, [hoursLoaded, selectedDayEmpty, date, blockedDates, getSlotsForDate, slotCapacity]);

  const maxPeopleForSlot = timeSlot ? remaining[timeSlot] ?? slotCapacity : slotCapacity;
  const sessionPpp = sessionPricePerPerson(sessionType, pricePerPerson);
  const totalPrice = useMemo(() => people * sessionPpp, [people, sessionPpp]);
  const afterDiscount = appliedDiscount ? appliedDiscount.finalAmount : totalPrice;
  const giftCardCover = giftCardBalance !== null ? Math.min(giftCardBalance, afterDiscount) : 0;
  const finalPrice = Math.max(0, afterDiscount - giftCardCover);

  // The total the applied discount was last validated against — lets the
  // effect below re-check the code when the party size changes the total,
  // so percentage/min-spend discounts can't go stale.
  const discountValidatedFor = useRef<number | null>(null);

  async function applyDiscount() {
    if (!discountCode.trim()) return;
    setDiscountChecking(true);
    setDiscountError("");
    try {
      const res = await fetch("/api/discount/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: discountCode, scope: "booking", amount: totalPrice }),
      });
      const data = await res.json();
      if (data.valid) {
        setAppliedDiscount({ code: data.code, discountAmount: data.discountAmount, finalAmount: data.finalAmount });
        discountValidatedFor.current = totalPrice;
      } else {
        setAppliedDiscount(null);
        setDiscountError(data.error || "Invalid code.");
      }
    } catch {
      setDiscountError("Could not validate code. Please try again.");
    }
    setDiscountChecking(false);
  }

  function removeDiscount() {
    setAppliedDiscount(null);
    setDiscountCode("");
    setDiscountError("");
    setShowDiscountField(false);
    discountValidatedFor.current = null;
  }

  // Re-validate the applied code whenever the order total changes (e.g. the
  // user adds another slime maker) — otherwise a stale discount amount would
  // be charged through to the PaymentIntent.
  useEffect(() => {
    if (!appliedDiscount || discountValidatedFor.current === totalPrice) return;
    discountValidatedFor.current = totalPrice;
    let cancelled = false;
    fetch("/api/discount/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: appliedDiscount.code, scope: "booking", amount: totalPrice }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.valid) {
          setAppliedDiscount({ code: data.code, discountAmount: data.discountAmount, finalAmount: data.finalAmount });
        } else {
          setAppliedDiscount(null);
          setDiscountError(data.error || "That code no longer applies to this total.");
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [totalPrice, appliedDiscount]);

  // Abandoned-booking capture — once a date, time slot and a syntactically
  // valid email are all present, save a draft (debounced) so the marketing
  // sweep can nudge non-payers. Fire-and-forget; never blocks the form.
  const draftKey = `${date}|${timeSlot}|${email.trim().toLowerCase()}`;
  useEffect(() => {
    if (!date || !timeSlot || !EMAIL_RE.test(email.trim())) return;
    if (status === "paid" || status === "confirming" || status === "payment") return;
    const t = setTimeout(() => {
      fetch("/api/booking-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), name: name.trim(), date, timeSlot, people }),
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, people, name, status]);

  async function validateGiftCard() {
    if (!giftCardCode.trim()) return;
    setGiftCardChecking(true);
    setGiftCardError("");
    try {
      const res = await fetch(`/api/gift-card-redeem?code=${encodeURIComponent(giftCardCode.trim())}`);
      const data = await res.json();
      if (data.valid) {
        setGiftCardBalance(data.balance);
      } else {
        setGiftCardBalance(null);
        setGiftCardError(data.error || "Invalid gift card code.");
      }
    } catch {
      setGiftCardError("Could not validate gift card. Please try again.");
    }
    setGiftCardChecking(false);
  }

  function removeGiftCard() {
    setGiftCardCode("");
    setGiftCardBalance(null);
    setGiftCardError("");
    setShowGiftCardField(false);
  }

  function selectSlot(slot: string) {
    setTimeSlot(slot);
    const rem = remaining[slot] ?? slotCapacity;
    if (people > rem) setPeople(Math.max(1, rem));
  }

  const fullSlots = timeSlots.filter(
    (s) => (remaining[s] ?? slotCapacity) === 0 && !isSlotInPast(s, date)
  );

  async function joinWaitlist() {
    setWlSending(true); setWlMsg(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, date, time_slot: wlSlot || fullSlots[0], people: wlPeople }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWlMsg({ type: "err", text: data.error || "Couldn't join the waitlist — please try again" });
      } else {
        setWlMsg({
          type: "ok",
          text: data.already
            ? "You're already on the waitlist for that slot — we'll be in touch!"
            : "You're on the waitlist! We'll email you if a space opens up.",
        });
      }
    } catch {
      setWlMsg({ type: "err", text: "Network error — please try again" });
    }
    setWlSending(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");

    if (!timeSlot) {
      setErrorMsg("Please select a time slot.");
      return;
    }
    if (people < 1 || people > slotCapacity) {
      setErrorMsg(`Group size must be between 1 and ${slotCapacity}.`);
      return;
    }
    const emailOk = EMAIL_RE.test(email);
    if (!emailOk) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    if (!termsAgreed) {
      setErrorMsg("You must agree to the Participation Terms & Consent to make a booking.");
      return;
    }

    // Don't allow booking in the past
    if (isSlotInPast(timeSlot, date)) {
      setErrorMsg("Cannot book a session in the past. Please choose a future time slot.");
      return;
    }

    setStatus("sending");

    // Record terms agreement for logged-in customers who haven't agreed yet
    if (customerSignedIn && !termsPreAgreed) {
      fetch("/api/account/agree-terms", { method: "POST" }).catch(() => {});
      setTermsPreAgreed(true);
    }

    // Daily + slot capacity re-check via the public availability endpoint —
    // the server re-validates again at payment creation.
    const avail = await fetch(`/api/availability?date=${date}`).then((r) => r.json()).catch(() => ({}));
    const dailyUsed = avail.dailyUsed || 0;
    if (dailyUsed + people > maxDaily) {
      setStatus("error");
      setErrorMsg(`Sorry, this date is fully booked. Please choose another date.`);
      loadAvailability(date);
      return;
    }

    const used = (avail.slotUsed && avail.slotUsed[timeSlot]) || 0;
    if (used + people > slotCapacity) {
      setStatus("error");
      setErrorMsg(`Sorry, only ${Math.max(0, slotCapacity - used)} spot(s) left in that slot. Please choose another.`);
      loadAvailability(date);
      return;
    }

    // Create payment — branch based on provider
    try {
      if (paymentProvider === "sumup") {
        // SumUp: redirect to hosted checkout
        const adSource = getAdSource();
        const res = await fetch("/api/sumup-booking-checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            phone,
            date,
            timeSlot,
            people,
            totalPrice: finalPrice,
            discountCode: appliedDiscount?.code,
            giftCardCode: giftCardBalance !== null ? giftCardCode : null,
            giftCardAmount: giftCardCover,
            adSource,
            gclid: getGclid(),
            sessionType,
            ...getMetaCookies(),
          }),
        });
        const data = await res.json();
        if (data.url) {
          localStorage.setItem("sumupBookingDetails", JSON.stringify({
            checkoutRef: data.checkoutRef,
            name, email, phone, date, timeSlot, people,
            totalPrice: finalPrice,
            discountCode: appliedDiscount?.code,
            giftCardCode: giftCardBalance !== null ? giftCardCode : null,
            giftCardAmount: giftCardCover,
            sessionType,
          }));
          window.location.href = data.url;
          return;
        } else {
          console.error("SumUp checkout error:", data.error);
          setStatus("error");
          setErrorMsg(data.error || "Payment setup failed. Please try again.");
          return;
        }
      }

      // Stripe: inline payment intent
      const adSource = getAdSource();
      const res = await fetch("/api/create-payment-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          date,
          timeSlot,
          people,
          totalPrice: finalPrice,
          isParty: false,
          discountCode: appliedDiscount?.code,
          giftCardCode: giftCardBalance !== null ? giftCardCode : null,
          giftCardAmount: giftCardCover,
          bookingRef,
          adSource,
          gclid: getGclid(),
          sessionType,
          ...getMetaCookies(),
        }),
      });
      const data = await res.json();
      if (data.free) {
        setBookingId(data.bookingId || "");
        setStatus("paid");
        trackPurchase(0, "GBP", data.bookingId, email || undefined);
        return;
      }
      if (data.clientSecret) {
        setClientSecret(data.clientSecret);
        setPaymentIntentId(data.paymentIntentId);
        trackInitiateCheckout(finalPrice, "GBP", data.paymentIntentId);
        const modeRes = await fetch("/api/stripe-mode");
        const modeData = await modeRes.json();
        setPublishableKey(modeData.publishableKey || "");
        setStatus("payment");
        return;
      } else {
        console.error("Payment intent error:", data.error);
        setStatus("error");
        setErrorMsg(data.error || "Payment setup failed. Please try again.");
        return;
      }
    } catch (err) {
      console.error("Payment intent fetch failed:", err);
      setStatus("error");
      setErrorMsg("Payment setup failed. Please try again.");
      return;
    }
  }

  return (
    <>
      {!isAdLanding && <Navbar />}

      <section className="hero-gradient pt-8 md:pt-[70px] pb-24 md:pb-40 text-center px-4">
        <div className="container">
          <h1 className={`font-display no-xmas-divider ${isAdLanding ? "text-[2rem]" : "text-[1.5rem]"} md:text-[3.2rem] mt-2 mb-2 text-ink`}>{c.booking_title}</h1>
          {!isAdLanding && (
            <div className="mt-5 max-w-md mx-auto">
              <Link
                href="/gift-card"
                className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white bg-gradient-to-r from-amber-400 via-hot-pink to-fuchsia-500 shadow-lg shadow-hot-pink/30 hover:shadow-xl hover:-translate-y-0.5 transition-all"
              >
                <span className="text-[0.85rem] font-semibold text-left">🎁 Buying a gift? Get them a slime voucher</span>
                <span className="font-display text-sm shrink-0">→</span>
              </Link>
            </div>
          )}
          {isAdLanding && (
            <div className="mt-6">
              <a href="#book" className="btn-primary btn-book-now inline-block !px-10 !py-4 !text-[1.05rem]">Book Your Slot</a>
            </div>
          )}
        </div>
      </section>

      <section ref={cardSectionRef} className="section px-4 !pt-0 !pb-24 md:!pb-20" id={isAdLanding ? "book" : undefined}>
        <div className="container max-w-2xl -mt-14 md:-mt-24 relative z-10">
          {status === "paid" ? (
            <div className="bg-white rounded-3xl p-6 md:p-10 shadow-sm">
              <div className="text-center mb-6">
                <div className="w-14 h-14 rounded-full bg-green-100 grid place-items-center mx-auto mb-4">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                </div>
                <h2 className="font-display text-xl md:text-2xl mb-2">Booking Confirmed!</h2>
                <p className="text-ink-soft text-sm">
                  We&apos;ve sent a confirmation to <strong className="text-ink">{email}</strong>. See you soon!
                </p>
              </div>

              {/* Capacity warnings set during confirm (e.g. slot went over
                  capacity while paying) — without this they were set but
                  never shown. */}
              {errorMsg && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl p-3 mb-4">
                  {errorMsg}
                </div>
              )}

              {/* Booking summary */}
              <div className="border-2 border-ink/[0.08] rounded-2xl overflow-hidden">
                <div className="bg-ink/[0.02] px-5 py-3 flex items-center justify-between">
                  <span className="text-[0.7rem] uppercase tracking-wider text-ink-soft font-semibold">Booking Details</span>
                  {bookingId && <span className="text-[0.7rem] text-ink-soft font-mono">Ref: {bookingId.slice(0, 8).toUpperCase()}</span>}
                </div>
                <div className="divide-y divide-ink/[0.06]">
                  <div className="flex items-center justify-between px-4 md:px-5 py-3.5 gap-2">
                    <span className="text-[0.85rem] text-ink-soft flex-shrink-0">Date</span>
                    <span className="text-[0.9rem] font-medium text-ink text-right">{new Date(date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 md:px-5 py-3.5 gap-2">
                    <span className="text-[0.85rem] text-ink-soft flex-shrink-0">Time</span>
                    <span className="text-[0.9rem] font-medium text-ink text-right">{timeSlot} — {timeSlot.split(":").map(Number).length === 2 ? (() => { const [h, m] = timeSlot.split(":").map(Number); const end = new Date(); end.setHours(h, m + 45); return `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`; })() : ""}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 md:px-5 py-3.5 gap-2">
                    <span className="text-[0.85rem] text-ink-soft flex-shrink-0">Slime Makers</span>
                    <span className="text-[0.9rem] font-medium text-ink">{people} {people === 1 ? "person" : "people"}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 md:px-5 py-3.5 gap-2">
                    <span className="text-[0.85rem] text-ink-soft flex-shrink-0">Name</span>
                    <span className="text-[0.9rem] font-medium text-ink text-right">{name}</span>
                  </div>
                  {phone && (
                    <div className="flex items-center justify-between px-4 md:px-5 py-3.5 gap-2">
                      <span className="text-[0.85rem] text-ink-soft flex-shrink-0">Phone</span>
                      <span className="text-[0.9rem] font-medium text-ink">{phone}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between px-4 md:px-5 py-3.5 gap-2">
                    <span className="text-[0.85rem] text-ink-soft flex-shrink-0">Total Paid</span>
                    <span className="text-[0.9rem] font-display text-ink">£{finalPrice.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Address + parking */}
              <div className="mt-4 bg-sky-blue-light/10 rounded-xl px-5 py-4 flex items-start gap-3">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-ink-soft flex-shrink-0 mt-0.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                <div className="flex-1">
                  <div className="text-[0.85rem] font-medium text-ink">Unit 3, The Barn, Market Place, Holt, NR25 6BW</div>
                  <div className="text-[0.8rem] text-ink-soft mt-0.5">Please arrive 5 minutes before your session</div>
                  <div className="text-[0.8rem] text-ink-soft mt-1">🅿️ {PARKING_NOTE}</div>
                  <a
                    href={STUDIO_MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary inline-block mt-3 !px-5 !py-2 !text-[0.8rem]"
                  >
                    Get Directions
                  </a>
                </div>
              </div>

              <button onClick={() => { setStatus("idle"); setBookingId(""); }} className="btn-primary w-full justify-center mt-6">
                Make Another Booking
              </button>

              {/* Loyalty stamp notification */}
              {loyaltyEnabled && (
                <div className="mt-4 bg-bright-lavender/10 rounded-xl px-5 py-4 flex items-center gap-3">
                  <span className="text-2xl">★</span>
                  <div>
                    <div className="text-[0.85rem] font-medium text-bright-lavender">You earned a loyalty stamp!</div>
                    <div className="text-[0.8rem] text-ink-soft mt-0.5">
                      Collect stamps for a free session.{" "}
                      <a href="/loyalty" className="underline hover:text-ink">Check your card →</a>
                    </div>
                  </div>
                </div>
              )}

              {/* Account creation offer */}
              {!customerSignedIn && (
                <div className="mt-4 bg-sky-blue-light/15 rounded-xl px-5 py-4">
                  <div className="text-[0.9rem] font-medium text-ink mb-1">Create an account to manage your bookings</div>
                  <div className="text-[0.8rem] text-ink-soft mb-3">
                    Sign up with the same email to track bookings, earn loyalty stamps, and get rewards — all in one place.
                  </div>
                  <a href={`/account/login?email=${encodeURIComponent(email)}`} className="btn-primary inline-block text-sm">
                    Create Account / Sign In
                  </a>
                </div>
              )}
            </div>
          ) : status === "cancelled" ? (
            <div className="bg-white rounded-3xl p-6 md:p-10 shadow-sm text-center">
              <div className="text-4xl md:text-5xl mb-4">😕</div>
              <h2 className="font-display text-xl md:text-2xl mb-3">Payment Cancelled</h2>
              <p className="text-ink-soft mb-6">
                Payment wasn&apos;t completed, so no booking has been made. You can try again below.
              </p>
              <button onClick={() => setStatus("idle")} className="btn-primary">
                Try Again
              </button>
            </div>
          ) : status === "confirming" ? (
            <div className="bg-white rounded-3xl p-8 md:p-10 shadow-sm text-center">
              <span className="inline-block w-8 h-8 border-4 border-ink/10 border-t-magenta rounded-full animate-spin mb-4"></span>
              <h2 className="font-display text-xl md:text-2xl mb-2">Payment received</h2>
              <p className="text-ink-soft text-sm">Confirming your booking…</p>
            </div>
          ) : status === "payment" ? (
            <div className="bg-white rounded-3xl p-5 md:p-8 shadow-sm">
              <h2 className="font-display text-lg md:text-xl mb-2 text-center">Complete Your Payment</h2>
              <p className="text-sm text-ink-soft text-center mb-1">
                <strong className="text-ink">{people} {people === 1 ? "person" : "people"}</strong> · {selectedSession === "slime" ? SESSION_LABELS[sessionType] : "Event"} · {new Date(date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} at <strong className="text-ink">{timeSlot}</strong> · <strong className="text-ink">£{finalPrice.toFixed(2)}</strong>
              </p>
              <p className="text-[0.8rem] text-ink-soft text-center mb-5">
                Confirmation will be emailed to <strong className="text-ink">{email}</strong>
              </p>
              <Suspense fallback={<div className="py-8 text-center text-ink-soft text-sm">Loading payment form...</div>}>
                <InlinePayment
                  clientSecret={clientSecret}
                  publishableKey={publishableKey}
                  amount={finalPrice}
                  email={email}
                  onSuccess={() => {
                    // Payment succeeded — NOW create the booking in the database.
                    // Show the "confirming" view so the user isn't left looking
                    // at the completed payment form while this (and any retry)
                    // runs.
                    setStatus("confirming");
                    async function confirmBooking(attempt = 0) {
                      try {
                        const res = await fetch("/api/confirm-booking", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            paymentIntentId,
                            name,
                            email,
                            phone,
                            date,
                            timeSlot,
                            people,
                            totalPrice: finalPrice,
                            isParty: false,
                            discountCode: appliedDiscount?.code,
                            giftCardCode: giftCardBalance !== null ? giftCardCode : null,
                            giftCardAmount: giftCardCover,
                            adSource: getAdSource(),
                            gclid: getGclid(),
                          }),
                        });
                        const data = await res.json();
                        if (res.ok && data.success) {
                          // Booking recorded server-side, which also sends the
                          // confirmation and admin emails.
                          if (data.bookingId) setBookingId(data.bookingId);
                          if (data.overCapacity) {
                            setErrorMsg("Your payment went through and your booking is saved, but this slot is now over capacity. We'll be in touch shortly to confirm or arrange an alternative.");
                          }
                          setStatus("paid");
                          trackPurchase(finalPrice, "GBP", paymentIntentId, email || undefined);
                        } else if (attempt < 2) {
                          // Retry after short delay
                          setTimeout(() => confirmBooking(attempt + 1), 1000);
                        } else {
                          // The Stripe webhook creates the booking as a fallback.
                          setStatus("paid");
                          trackPurchase(finalPrice, "GBP", paymentIntentId, email || undefined);
                        }
                      } catch {
                        if (attempt < 2) {
                          setTimeout(() => confirmBooking(attempt + 1), 1000);
                        } else {
                          // The Stripe webhook creates the booking as a fallback.
                          setStatus("paid");
                          trackPurchase(finalPrice, "GBP", paymentIntentId, email || undefined);
                        }
                      }
                    }
                    confirmBooking();
                  }}
                  onCancel={() => {
                    // "← Back" means "fix my details", not "abandon the
                    // booking" — return to the form rather than the
                    // Payment Cancelled screen, and refresh availability in
                    // case the slot filled while they were paying.
                    setStatus("idle");
                    setClientSecret("");
                    setErrorMsg("");
                    loadAvailability(date);
                  }}
                />
              </Suspense>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="booking-form-card bg-white rounded-3xl p-5 md:p-8 shadow-xl shadow-ink/10 ring-1 ring-ink/[0.06]">

              <h2 className="font-display text-xl md:text-2xl text-ink mb-5 text-center">Let&apos;s get you booked in</h2>

              <div className="mb-6">
                <label className="block text-sm font-medium mb-2">{isAdLanding ? "1 · What date?" : "What date?"}</label>
                <Calendar value={date} onChange={(d) => { setDate(d); setSelectedSession("slime"); setSelectedEvent(null); setTimeSlot(""); }} min={todayISO()} disableDays={[]} blockedDates={[...blockedDates.filter((bd) => {
                  // Don't block dates that have an 'open' override
                  const ov = dateOverrides.find((o) => o.date === bd);
                  if (ov && ov.is_open) return false;
                  // Don't block dates that have events
                  if (eventDates.includes(bd)) return false;
                  return true;
                }), ...getClosedDates().filter((d) => !eventDates.includes(d)), ...getClosedOverrideDates().filter((d) => !eventDates.includes(d))]} />
                {nextAvailable && nextAvailable !== date && selectedDayEmpty && (
                  <button
                    type="button"
                    onClick={() => { setDate(nextAvailable); setSelectedSession("slime"); setSelectedEvent(null); setTimeSlot(""); }}
                    className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-hot-pink/40 bg-hot-pink/5 px-4 py-2.5 text-[0.85rem] font-medium text-hot-pink hover:bg-hot-pink/10 hover:border-hot-pink/60 transition-colors"
                  >
                    ⚡ {timeSlots.length === 0 ? "Closed on this day" : "Fully booked"} — next available:{" "}
                    {new Date(nextAvailable + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} →
                  </button>
                )}
              </div>

              {/* Experience picker — the three standard sessions are always
                  offered; special events appear when the day has them. */}
              {(timeSlots.length > 0 || dayEvents.length > 0) && (
              <div className="mb-6">
                <label className="block text-sm font-medium mb-3">{isAdLanding ? "2 · Choose your experience" : "Choose your experience"}</label>
                {loadingSlots ? (
                  <div className="text-sm text-ink-soft py-4 text-center">Checking availability...</div>
                ) : (
                  <div className="space-y-2">
                    {/* Standard session cards */}
                    {timeSlots.length > 0 && SESSION_TYPES.map((t) => {
                      const isSelected = selectedSession === "slime" && sessionType === t;
                      const emoji = t === "slime" ? "🫧" : t === "squishy" ? "🧸" : "✨";
                      const mins = SESSION_MINUTES[t];
                      return (
                        <button
                          type="button"
                          key={t}
                          onClick={() => { setSessionType(t); setSelectedSession("slime"); setSelectedEvent(null); setTimeSlot(""); }}
                          className={`w-full flex items-center justify-between rounded-xl border-2 px-4 py-3 transition-all text-left ${
                            isSelected
                              ? "border-sky-blue-light bg-sky-blue-light/10 shadow-sm"
                              : "border-ink/10 bg-white hover:border-ink/20"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-lg bg-bright-lavender/20 grid place-items-center text-2xl flex-shrink-0">{emoji}</div>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-ink truncate">{SESSION_LABELS[t]}</div>
                              <div className="text-[0.75rem] text-ink-soft">
                                {mins >= 60 ? `${mins / 60} hour` : `${mins} mins`} · £{sessionPricePerPerson(t, pricePerPerson).toFixed(2)}/person
                              </div>
                              <div className="text-[0.7rem] text-ink-soft/80">
                                {t === "combo" ? "Your experience will be approximately one hour" : "Your experience will be approx 30–45 mins"}
                              </div>
                            </div>
                          </div>
                          <div className="flex-shrink-0 ml-2 text-[0.8rem] font-medium text-sky-blue-light">
                            {isSelected ? "Selected" : "Select →"}
                          </div>
                        </button>
                      );
                    })}

                    {/* Event cards */}
                    {dayEvents.map((evt) => {
                      const isFull = evt.spots_remaining <= 0;
                      const isSelected = selectedSession === evt.instance_id;
                      return (
                        <button
                          type="button"
                          key={evt.instance_id}
                          disabled={isFull}
                          onClick={() => { setSelectedSession(evt.instance_id); setSelectedEvent(evt); setEvtQty(1); setEvtName(name); setEvtEmail(email); setEvtPhone(phone); setEvtMsg(null); setTimeSlot(""); }}
                          className={`w-full flex items-center justify-between rounded-xl border-2 px-4 py-3 transition-all text-left ${
                            isFull
                              ? "border-ink/10 bg-ink/[0.02] opacity-60 cursor-not-allowed"
                              : isSelected
                              ? "border-sky-blue-light bg-sky-blue-light/10 shadow-sm"
                              : "border-ink/10 bg-white hover:border-ink/20"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {evt.image_url ? (
                              <Image src={evt.image_url} alt="" width={48} height={48} className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-purple-100 grid place-items-center text-2xl flex-shrink-0">✨</div>
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-ink truncate">{evt.title}</div>
                              <div className="text-[0.75rem] text-ink-soft">
                                {evt.start_time} · {evt.duration_minutes} min · £{evt.price}{evt.pricing_model === "per_person" ? "/person" : "/ticket"}
                              </div>
                            </div>
                          </div>
                          <div className="flex-shrink-0 ml-2 text-[0.8rem] font-medium">
                            {isFull ? <span className="text-ink-soft">Full</span> : isSelected ? <span className="text-sky-blue-light">Selected</span> : <span className="text-ink-soft">{evt.spots_remaining} left →</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              )}

              {/* Closed-day notice — only as a fallback when the
                  next-available scan found nothing (the chip covers the
                  normal case, so we don't say it twice). */}
              {dayEvents.length === 0 && !loadingSlots && timeSlots.length === 0 && scanState === "done" && !nextAvailable && (
                <div className="mb-6 text-sm text-ink-soft py-4 text-center bg-ink/[0.03] rounded-xl">
                  We&apos;re closed on this day. Please choose another date.
                </div>
              )}
              {dayEvents.length === 0 && !loadingSlots && timeSlots.length === 0 && scanState === "scanning" && (
                <div className="mb-6 text-sm text-ink-soft py-4 text-center">
                  Finding the next available day…
                </div>
              )}

              {/* Time slots — only when Slime Making Session is selected */}
              {selectedSession === "slime" && timeSlots.length > 0 && (
                <div className="mb-6">
                  <label className="block text-sm font-medium mb-3">{isAdLanding ? "3 · What time?" : "What time?"}</label>
                  {loadingSlots ? (
                    <div className="text-sm text-ink-soft py-4 text-center">Checking availability...</div>
                  ) : (
                    <div className={`grid ${isAdLanding ? "grid-cols-3" : "grid-cols-2"} sm:grid-cols-3 gap-2 md:gap-3`}>
                      {timeSlots.map((slot) => {
                        const rem = remaining[slot] ?? slotCapacity;
                        const full = rem === 0;
                        const past = isSlotInPast(slot, date);
                        const disabled = full || past;
                        return (
                          <button
                            type="button"
                            key={slot}
                            disabled={disabled}
                            onClick={() => selectSlot(slot)}
                            className={`rounded-xl py-3 text-sm font-display transition-all ${
                              disabled
                                ? "bg-ink/[0.03] text-ink/30 cursor-not-allowed"
                                : timeSlot === slot
                                ? "bg-sky-blue-light text-ink shadow-sm"
                                : "bg-ink/[0.04] text-ink hover:bg-sky-blue-light/30"
                            }`}
                          >
                            {slot}
                            <span className={`block text-[0.65rem] font-body normal-case mt-0.5 ${!disabled && rem <= 3 ? "text-hot-pink font-semibold" : ""}`}>
                              {past ? "Past" : full ? "Full" : rem <= 3 ? `Only ${rem} left!` : `${rem} left`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {!loadingSlots && fullSlots.length > 0 && (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setShowWaitlist(!showWaitlist)}
                        className="text-[0.85rem] text-bright-lavender font-medium hover:underline"
                      >
                        {showWaitlist ? "Hide waitlist" : "Sold out? Join the waitlist →"}
                      </button>
                      {showWaitlist && (
                        <div className="mt-3 bg-white border border-ink/[0.08] rounded-xl p-4">
                          <p className="text-[0.85rem] text-ink-soft mb-3">
                            Leave your details and we&apos;ll email you if a space opens up on this date.
                          </p>
                          <div className="grid grid-cols-2 gap-3 mb-3">
                            <div>
                              <label className="block text-[0.8rem] font-medium mb-1">Full slot</label>
                              <select
                                value={wlSlot || fullSlots[0]}
                                onChange={(e) => setWlSlot(e.target.value)}
                                className="w-full px-3 py-2 border-2 border-ink/15 rounded-xl text-sm bg-white focus:outline-none focus:border-sky-blue-light"
                              >
                                {fullSlots.map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[0.8rem] font-medium mb-1">People</label>
                              <div className="flex items-center gap-2">
                                <button type="button" onClick={() => setWlPeople(Math.max(1, wlPeople - 1))} className="stepper-btn w-8 h-8 rounded-full grid place-items-center transition-all">−</button>
                                <span className="font-display w-6 text-center">{wlPeople}</span>
                                <button type="button" onClick={() => setWlPeople(Math.min(20, wlPeople + 1))} className="stepper-btn w-8 h-8 rounded-full grid place-items-center transition-all">+</button>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={joinWaitlist}
                            disabled={wlSending}
                            className="w-full px-4 py-2.5 rounded-full bg-bright-lavender text-white text-[0.9rem] font-medium disabled:opacity-60"
                          >
                            {wlSending ? "Joining…" : "Join Waitlist"}
                          </button>
                          {wlMsg && <p className={`text-[0.8rem] mt-2 text-center ${wlMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>{wlMsg.text}</p>}
                          <p className="text-[0.7rem] text-ink-soft mt-2 text-center">Uses the name &amp; email fields below.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Event booking form — only when an event is selected */}
              {selectedSession !== "slime" && selectedEvent && (
                <div className="mb-6 bg-white border border-ink/[0.08] rounded-xl p-4">
                  <h3 className="font-display text-sm mb-3 text-ink">{selectedEvent.title} — {selectedEvent.start_time}</h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Name *</label>
                      <input type="text" value={evtName} onChange={(e) => setEvtName(e.target.value)} placeholder="Your name"
                        autoComplete="name"
                        className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Email *</label>
                      <input type="email" value={evtEmail} onChange={(e) => setEvtEmail(e.target.value)} placeholder="you@example.com"
                        autoComplete="email"
                        className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Phone (optional)</label>
                      <input type="tel" value={evtPhone} onChange={(e) => setEvtPhone(e.target.value)} placeholder="07123 456789"
                        autoComplete="tel"
                        className="w-full px-4 py-2.5 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">
                        {selectedEvent.pricing_model === "per_person" ? "Number of People" : "Number of Tickets"}
                      </label>
                      <div className="flex items-center gap-3">
                        <button type="button" onClick={() => setEvtQty(Math.max(1, evtQty - 1))}
                          className="stepper-btn w-9 h-9 rounded-full grid place-items-center transition-all">−</button>
                        <span className="font-display text-lg w-8 text-center">{evtQty}</span>
                        <button type="button" onClick={() => setEvtQty(Math.min(selectedEvent.spots_remaining ?? 10, evtQty + 1))}
                          className="stepper-btn w-9 h-9 rounded-full grid place-items-center transition-all">+</button>
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-3 flex justify-between">
                      <span className="text-sm text-ink-soft">Total</span>
                      <span className="font-display font-bold text-ink">£{(selectedEvent.price * evtQty).toFixed(2)}</span>
                    </div>
                  </div>
                  {evtMsg && (
                    <p className={`text-sm mt-3 ${evtMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>{evtMsg.text}</p>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      if (!evtName.trim() || !evtEmail.trim()) { setEvtMsg({ type: "err", text: "Please enter your name and email." }); return; }
                      if (!EMAIL_RE.test(evtEmail)) { setEvtMsg({ type: "err", text: "Please enter a valid email." }); return; }
                      setEvtBooking(true); setEvtMsg(null);
                      try {
                        const res = await fetch("/api/event-bookings", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            instance_id: selectedEvent.instance_id,
                            event_id: selectedEvent.event_id,
                            name: evtName.trim(), email: evtEmail.trim(), phone: evtPhone.trim() || undefined,
                            quantity: evtQty,
                            adSource: getAdSource(),
                            gclid: getGclid(),
                          }),
                        });
                        const data = await res.json();
                        if (data.error) { setEvtMsg({ type: "err", text: data.error }); }
                        else if (data.url) { window.location.href = data.url; }
                        else { setEvtMsg({ type: "ok", text: "Booking confirmed!" }); }
                      } catch { setEvtMsg({ type: "err", text: "Network error. Please try again." }); }
                      setEvtBooking(false);
                    }}
                    disabled={evtBooking}
                    className="btn-primary text-sm w-full justify-center inline-flex items-center gap-2 mt-4 disabled:opacity-60"
                  >
                    {evtBooking ? "Processing..." : `Continue to Payment — £${(selectedEvent.price * evtQty).toFixed(2)}`}
                  </button>
                </div>
              )}

              {selectedSession === "slime" && (
              <>
              <div className="mb-6 bg-white border border-ink/[0.08] rounded-2xl px-4 py-4 md:px-5 md:py-5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="text-sm font-medium">
                    {isAdLanding ? `4 · How many ${sessionParticipantLabel(sessionType, 2)}?` : `How many ${sessionParticipantLabel(sessionType, 2)}?`}
                    {timeSlot && <span className="text-ink-soft font-normal"> (max {maxPeopleForSlot} left)</span>}
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPeople((p) => Math.max(1, p - 1))}
                      disabled={people <= 1}
                      className="stepper-btn w-10 h-10 rounded-full text-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      −
                    </button>
                    <span className="font-display text-2xl w-10 text-center">{people}</span>
                    <button
                      type="button"
                      onClick={() => setPeople((p) => Math.min(slotCapacity, maxPeopleForSlot, p + 1))}
                      disabled={people >= Math.min(slotCapacity, maxPeopleForSlot)}
                      className="stepper-btn w-10 h-10 rounded-full text-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      +
                    </button>
                  </div>
                </div>
                {timeSlot && (
                  <div className="mt-3 pt-3 border-t border-ink/[0.06] flex items-center justify-between gap-2">
                    <span className="text-[0.8rem] text-ink-soft">Running total</span>
                    <span className="font-display text-lg text-ink">
                      £{totalPrice.toFixed(2)}
                      {people > 1 && <span className="text-[0.75rem] text-ink-soft font-body"> ({people} × £{sessionPpp.toFixed(2)})</span>}
                    </span>
                  </div>
                )}
              </div>

              {isAdLanding && (
                <label className="block text-sm font-medium mb-3">4 · Your details</label>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Your Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoComplete="name"
                    placeholder="Jane Smith"
                    className="w-full px-4 py-3 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setEmailTouched(true)}
                    required
                    autoComplete="email"
                    placeholder="jane@example.com"
                    className="w-full px-4 py-3 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light"
                  />
                  {emailInvalid && (
                    <p className="text-[0.75rem] text-hot-pink mt-1.5">That doesn&apos;t look like a valid email address.</p>
                  )}
                  {!emailInvalid && emailSuggestion && (
                    <button
                      type="button"
                      onClick={() => { setEmail(emailSuggestion); setEmailTouched(false); }}
                      className="text-[0.75rem] text-amber-600 font-medium hover:underline mt-1.5"
                    >
                      Did you mean {emailSuggestion}? Tap to fix
                    </button>
                  )}
                </div>
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium mb-2">Phone Number (optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  placeholder="07900 123456"
                  className="w-full px-4 py-3 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light"
                />
                {isAdLanding && (
                  <p className="text-[0.72rem] text-ink-soft mt-1.5">Only used if we need to reach you about your booking.</p>
                )}
              </div>

              {/* Discount code / gift card — collapsed behind toggle pills so
                  the form stays clean for the vast majority who have neither. */}
              <div className="mb-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-[0.7rem] font-semibold uppercase tracking-wider text-ink-soft">Have a discount code or gift card?</span>
                  <span className="flex-1 h-px bg-ink/[0.07]" />
                </div>
                <div className="space-y-2">
                  {appliedDiscount && (
                    <div className="flex items-center justify-between bg-green-50 border-2 border-green-200 rounded-xl p-3">
                      <div>
                        <span className="text-[0.85rem] font-medium text-green-700">Code &quot;{appliedDiscount.code}&quot; applied</span>
                        <span className="text-[0.8rem] text-green-600 ml-2">−£{appliedDiscount.discountAmount.toFixed(2)}</span>
                      </div>
                      <button type="button" onClick={removeDiscount} className="text-[0.8rem] text-ink-soft hover:text-hot-pink">Remove</button>
                    </div>
                  )}
                  {giftCardBalance !== null && (
                    <div className="flex items-center justify-between bg-purple-50 border-2 border-purple-200 rounded-xl p-3">
                      <div>
                        <span className="text-[0.85rem] font-medium text-purple-700">Gift card applied</span>
                        <span className="text-[0.8rem] text-purple-600 ml-2">£{giftCardBalance.toFixed(2)} available</span>
                      </div>
                      <button type="button" onClick={removeGiftCard} className="text-[0.8rem] text-ink-soft hover:text-hot-pink">Remove</button>
                    </div>
                  )}

                  {(!appliedDiscount || giftCardBalance === null) && (
                    <div className="flex flex-wrap gap-2">
                      {!appliedDiscount && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowDiscountField((v) => {
                              const next = !v;
                              // On /go opening the discount field also opens the
                              // gift card one — fewer lines for ad traffic.
                              if (next && isAdLanding) setShowGiftCardField(true);
                              return next;
                            });
                          }}
                          className={`px-3.5 py-1.5 rounded-full text-[0.8rem] font-medium border-2 transition-colors ${
                            showDiscountField
                              ? "border-sky-blue-light bg-sky-blue-light/10 text-ink"
                              : "border-ink/15 text-ink-soft hover:border-ink/30 hover:text-ink"
                          }`}
                        >
                          🏷️ Discount code
                        </button>
                      )}
                      {giftCardBalance === null && (
                        <button
                          type="button"
                          onClick={() => setShowGiftCardField((v) => !v)}
                          className={`px-3.5 py-1.5 rounded-full text-[0.8rem] font-medium border-2 transition-colors ${
                            showGiftCardField
                              ? "border-sky-blue-light bg-sky-blue-light/10 text-ink"
                              : "border-ink/15 text-ink-soft hover:border-ink/30 hover:text-ink"
                          }`}
                        >
                          🎁 Gift card
                        </button>
                      )}
                    </div>
                  )}

                  {showDiscountField && !appliedDiscount && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={discountCode}
                        onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyDiscount())}
                        placeholder="Discount code"
                        className="flex-1 min-w-0 px-4 py-2.5 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light uppercase"
                      />
                      <button
                        type="button"
                        onClick={applyDiscount}
                        disabled={discountChecking || !discountCode.trim()}
                        className="shrink-0 px-4 py-2.5 rounded-xl bg-ink/5 text-ink text-sm font-medium hover:bg-ink/10 disabled:opacity-60"
                      >
                        {discountChecking ? "..." : "Apply"}
                      </button>
                    </div>
                  )}
                  {showGiftCardField && giftCardBalance === null && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={giftCardCode}
                        onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), validateGiftCard())}
                        placeholder="SS-XXXXX"
                        className="flex-1 min-w-0 px-4 py-2.5 border-2 border-ink/15 rounded-xl text-base md:text-sm focus:outline-none focus:border-sky-blue-light uppercase"
                      />
                      <button
                        type="button"
                        onClick={validateGiftCard}
                        disabled={giftCardChecking || !giftCardCode.trim()}
                        className="shrink-0 px-4 py-2.5 rounded-xl bg-ink/5 text-ink text-sm font-medium hover:bg-ink/10 disabled:opacity-60"
                      >
                        {giftCardChecking ? "..." : "Apply"}
                      </button>
                    </div>
                  )}
                </div>
                {discountError && (
                  <p className="text-[0.8rem] text-hot-pink mt-1.5">{discountError}</p>
                )}
                {giftCardError && (
                  <p className="text-[0.8rem] text-hot-pink mt-1.5">{giftCardError}</p>
                )}
              </div>

              <div className="bg-gradient-to-r from-amber-400 via-hot-pink to-fuchsia-500 rounded-2xl px-5 py-4 md:px-6 md:py-5 mb-6 shadow-lg shadow-hot-pink/30">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[0.65rem] font-bold uppercase tracking-[0.15em] text-white/80">Total</div>
                    <div className="text-[0.85rem] md:text-sm font-semibold text-white truncate">
                      {people} {sessionParticipantLabel(sessionType, people)} × £{sessionPpp.toFixed(2)}
                      {selectedSession === "slime" && sessionType !== "slime" && (
                        <span className="font-normal text-white/80"> · {SESSION_LABELS[sessionType]}</span>
                      )}
                      {timeSlot && (
                        <span className="font-normal text-white/80">
                          {" · "}{new Date(date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} at {timeSlot}
                        </span>
                      )}
                    </div>
                    {appliedDiscount && (
                      <div className="text-[0.75rem] font-semibold text-white/90">Discount −£{appliedDiscount.discountAmount.toFixed(2)}</div>
                    )}
                    {giftCardCover > 0 && (
                      <div className="text-[0.75rem] font-semibold text-white/90">Gift card −£{giftCardCover.toFixed(2)}</div>
                    )}
                  </div>
                  <span className="font-display text-3xl md:text-4xl text-white drop-shadow-md shrink-0">£{finalPrice.toFixed(2)}</span>
                </div>
              </div>

              {/* Terms & Consent */}
              <div className="mb-6">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAgreed}
                    onChange={(e) => setTermsAgreed(e.target.checked)}
                    className="accent-hot-pink w-5 h-5 mt-0.5 flex-shrink-0"
                  />
                  <span className="text-[0.7rem] text-ink-soft leading-relaxed">
                    I confirm that I am aged 18 or over and have read and agree to The Slime Studio Participation Terms & Consent. Where I am booking for or accompanying children, I confirm that I am authorised to accept these terms on their behalf.
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowTerms(!showTerms)}
                  className="text-[0.7rem] text-hot-pink font-medium hover:underline mt-1.5 w-full text-center"
                >
                  {showTerms ? "Hide" : "Read"} Participation Terms & Consent
                </button>
                {showTerms && (
                  <div className="bg-white border border-ink/[0.08] rounded-xl p-4 mb-3 text-[0.8rem] text-ink-soft leading-relaxed max-h-64 overflow-y-auto">
                    <p className="font-medium text-ink mb-2">Participation Terms & Consent</p>
                    <p className="mb-2">By booking and/or participating in a slime, squishy or combo session at The Slime Studio, I confirm that I have read and agree to the following:</p>
                    <ul className="list-disc pl-4 space-y-1.5 mb-3">
                      <li><strong className="text-ink">Our sessions are not suitable for children under 3 years of age and children under 3 may not take part.</strong> Some items, including charms and decorations, are small parts and present a choking hazard to young children.</li>
                      <li>I understand that our sessions are hands-on activities involving craft materials and ingredients, including glue, activator, colours, scents, charms and decorative materials.</li>
                      <li><strong className="text-ink">All bookings and payments are non-refundable.</strong> If you need to change or cancel your booking, please contact us as soon as possible — we&apos;ll always try to help, but we are unable to offer refunds.</li>
                      <li>I agree that I, and any children in my care, will follow instructions given by The Slime Studio staff during the session.</li>
                      <li>Children remain the responsibility of their accompanying parent, guardian or responsible adult and must be appropriately supervised throughout their visit.</li>
                      <li>I am responsible for making The Slime Studio aware of any relevant allergies, sensitivities or reactions to ingredients, fragrances or craft materials before taking part.</li>
                      <li>Slime, squishies, charms and all session ingredients and materials are not edible and must not be eaten or placed in or near the mouth or eyes.</li>
                      <li>I understand that our sessions can be messy. The Slime Studio cannot accept responsibility for staining or damage to clothing or personal belongings, so suitable clothing should be worn.</li>
                    </ul>
                    <p className="font-medium text-ink mb-1">Taking Your Creations Home</p>
                    <p className="mb-2">Once slime, squishies, charms or other items made or supplied during a session have left The Slime Studio premises, their use, storage and supervision are the responsibility of the customer and/or the child&apos;s parent or guardian. The Slime Studio does not accept responsibility for how creations are played with or used once they have left the premises. Children should be appropriately supervised when playing with their slime and charms, particularly where small parts are present.</p>
                  </div>
                )}
              </div>

              </>
              )}

              {errorMsg && selectedSession === "slime" && (
                <div className="bg-red-100 text-red-700 text-sm rounded-xl p-3 mb-5">
                  {errorMsg}
                </div>
              )}

              {selectedSession === "slime" && (
              <div className="text-center">
                <a
                  href={GOOGLE_REVIEWS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mb-3 inline-flex items-center gap-1.5 text-[0.8rem] text-ink-soft hover:text-ink transition-colors"
                >
                  <span className="text-amber-500 tracking-wide" aria-hidden="true">★★★★★</span>
                  <span><strong className="text-ink">5.0</strong> on Google</span>
                </a>
                <button type="submit" id="booking-pay" disabled={status === "sending"} className="btn-primary disabled:opacity-60 w-full justify-center inline-flex items-center gap-2">
                  {status === "sending" && (
                    <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                  )}
                  {status === "sending" ? "Processing..." : finalPrice === 0 ? "Confirm Booking" : `Continue to Payment — £${finalPrice.toFixed(2)}`}
                </button>
                <p className="mt-3 flex items-center justify-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-[0.7rem] font-medium text-green-700">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor" />
                      <path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                      <circle cx="12" cy="15.5" r="1.7" fill="#f0fdf4" />
                    </svg>
                    Safe &amp; secure checkout · Instant confirmation by email
                  </span>
                </p>
                <PaymentBadges className="mt-3" />
              </div>
              )}
            </form>
          )}
        </div>

        <div className="container max-w-2xl mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <a
            href={STUDIO_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="festive-pill festive-red group inline-flex items-center gap-2.5 bg-white/75 backdrop-blur rounded-full pl-2 pr-4 py-1.5 text-[0.85rem] text-ink shadow-sm border border-white/70 hover:bg-white hover:shadow-md hover:-translate-y-0.5 transition-all"
          >
            <span className="w-7 h-7 rounded-full bg-hot-pink/15 grid place-items-center text-[0.9rem]">📍</span>
            <span className="font-medium">Unit 3, The Barn, Market Place, Holt</span>
            <span className="font-semibold text-hot-pink group-hover:underline underline-offset-2">Directions →</span>
          </a>
          <div className="festive-pill festive-green inline-flex items-center gap-2.5 bg-white/75 backdrop-blur rounded-full pl-2 pr-4 py-1.5 text-[0.85rem] text-ink shadow-sm border border-white/70">
            <span className="w-7 h-7 rounded-full bg-sky-blue-light/25 grid place-items-center text-[0.9rem]">🚶</span>
            <span className="font-medium">{c.booking_walkins}</span>
          </div>
          <Link
            href="/gift-card"
            className="festive-pill festive-gold inline-flex items-center gap-2.5 bg-bright-lavender/40 backdrop-blur rounded-full pl-2 pr-4 py-1.5 text-[0.85rem] text-ink shadow-sm border border-white/70 hover:bg-bright-lavender/60 hover:-translate-y-0.5 transition-all"
          >
            <span className="w-7 h-7 rounded-full bg-bright-lavender/30 grid place-items-center text-[0.9rem]">🎁</span>
            <span className="font-medium">Gift vouchers →</span>
          </Link>
        </div>

        {/* Sticky booking summary — mobile only, keeps date/time/price and
            the pay CTA reachable while scrolling the form. */}
        {(status === "idle" || status === "sending") && selectedSession === "slime" && (
          <div className="fixed bottom-0 inset-x-0 z-[900] md:hidden bg-ink/95 backdrop-blur text-white px-4 py-3 flex items-center gap-3 shadow-[0_-6px_24px_rgba(0,0,0,0.18)]">
            <div className="flex-1 min-w-0">
              <p className="text-[0.95rem] font-display truncate">
                {timeSlot
                  ? `${date ? new Date(date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : ""} · ${timeSlot}`
                  : date
                    ? `${new Date(date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} — pick a time`
                    : "Pick a date & time"}
              </p>
              <p className="text-[0.7rem] text-white/60">{timeSlot ? "Scroll down for details & payment" : "Step 1 of 3"}</p>
            </div>
            <button
              type="button"
              onClick={() => document.getElementById("booking-pay")?.scrollIntoView({ behavior: "smooth", block: "center" })}
              className="shrink-0 bg-hot-pink text-on-accent font-display font-semibold rounded-full px-5 py-2.5 text-[0.9rem] hover:opacity-90 transition-opacity"
            >
              {timeSlot ? `Book — £${finalPrice.toFixed(2)}` : "Details ↓"}
            </button>
          </div>
        )}
      </section>

      {isAdLanding && (
        <>
          {/* How it works — same steps as the homepage, content-managed */}
          <section className="section px-4">
            <div className="container">
              <div className="text-center mb-8 md:mb-12">
                <h2 className="font-display text-[1.8rem] md:text-[2.6rem] mt-4 mb-3 text-ink">{c.how_it_works_title}</h2>
                <p className="text-[1.05rem] text-ink-soft max-w-[620px] mx-auto">{c.how_it_works_text}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
                {[
                  { img: "/images/slime_studio_slime_toppings.jpg.jpeg", title: c.how_it_works_step1_title, desc: c.how_it_works_step1_desc },
                  { img: "/images/slime_mixing.jpg.jpeg", title: c.how_it_works_step2_title, desc: c.how_it_works_step2_desc },
                  { img: "/images/pink_slime_action.jpg.jpeg", title: c.how_it_works_step3_title, desc: c.how_it_works_step3_desc },
                  { img: "/images/purple_finished_slime.jpg.jpeg", title: c.how_it_works_step4_title, desc: c.how_it_works_step4_desc },
                ].map((step) => (
                  <div key={step.title} className="bg-white rounded-[16px] md:rounded-[20px] p-4 md:p-9 shadow-sm flex items-center gap-4 sm:block sm:text-center">
                    <div className="relative w-[56px] h-[56px] md:w-[72px] md:h-[72px] rounded-full overflow-hidden flex-shrink-0 sm:mx-auto sm:mb-3 md:mb-4">
                      <Image src={step.img} alt={step.title} fill sizes="72px" className="object-cover" />
                    </div>
                    <div>
                      <h3 className="font-display text-[1rem] md:text-[1.15rem] mb-0.5 md:mb-1.5">{step.title}</h3>
                      <p className="text-[0.85rem] md:text-[0.9rem] text-ink-soft">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Why choose us */}
          <section className="section px-4">
            <div className="container">
              <div className="text-center mb-8 md:mb-12">
                <h2 className="font-display text-[1.8rem] md:text-[2.6rem] mt-4 max-w-3xl mx-auto text-ink">{c.why_choose_title}</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-6 max-w-3xl mx-auto">
                {[
                  { icon: "👨‍👩‍👧", title: c.why_choose_item1_title, desc: c.why_choose_item1_desc },
                  { icon: "🎓", title: c.why_choose_item2_title, desc: c.why_choose_item2_desc },
                  { icon: "✨", title: c.why_choose_item3_title, desc: c.why_choose_item3_desc },
                ].map((item) => (
                  <div key={item.title} className="bg-white rounded-[16px] md:rounded-[20px] p-5 md:p-8 shadow-sm text-center">
                    <div className="text-[1.8rem] md:text-[2.5rem] mb-2 md:mb-3">{item.icon}</div>
                    <h3 className="font-display text-[1rem] md:text-[1.05rem] mb-1.5 md:mb-2">{item.title}</h3>
                    <p className="text-[0.85rem] md:text-[0.9rem] text-ink-soft">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {/* What to Expect — always expanded on the /go landing page */}
      <section className="py-8 md:py-10 px-4 bg-cream">
        <div className="container max-w-2xl">
          <div className="bg-white rounded-2xl p-5 md:p-7 shadow-sm">
            <button
              type="button"
              onClick={() => setShowWhatToExpect(!showWhatToExpect)}
              className="w-full flex items-center justify-between text-left"
            >
              <h2 className="font-display text-[1.1rem] md:text-[1.3rem] text-ink">What to Expect</h2>
              <span className="text-ink-soft text-[1.2rem] transition-transform" style={{ transform: showWhatToExpect ? "rotate(180deg)" : "" }}>⌄</span>
            </button>
            {(showWhatToExpect || isAdLanding) && (
              <div className={`mt-4 space-y-3 ${isAdLanding ? "text-[0.92rem] md:text-[1rem]" : "text-[0.85rem] md:text-[0.9rem]"} text-ink-soft leading-relaxed`}>
                <div className="flex gap-3">
                  <span className="text-[1.1rem] flex-shrink-0">🕐</span>
                  <p>Sessions are booked on the hour — Slime Making and Squishy Making sessions last <strong className="text-ink">45 minutes</strong>, and the Slime &amp; Squishy combo takes the full <strong className="text-ink">hour</strong>. The actual experience can take anywhere from 30 minutes to the full session, depending on age and ability. Some slime makers are finished in half an hour and ready to go; others take the whole time to sit and play with their slime. Both are completely normal! Please arrive 5 minutes before your slot so we can get you set up and ready to squish!</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-[1.1rem] flex-shrink-0">🎨</span>
                  <p>Choose your slime type, pick your colours, add scents and decorations — everything is included in the price. Your creation is yours to take home.</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-[1.1rem] flex-shrink-0">👕</span>
                  <p>Slime-making can get a little messy! We provide aprons, but we recommend wearing clothes you don&apos;t mind getting a bit sticky.</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-[1.1rem] flex-shrink-0">👶</span>
                  <p>Suitable for all ages — kids to grandparents. Children under 5 may need a grown-up to help them.</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-[1.1rem] flex-shrink-0">📍</span>
                  <p>We&apos;re at <strong className="text-ink">Unit 3, The Barn, Market Place, Holt, NR25 6BW</strong> — <a href={STUDIO_MAPS_URL} target="_blank" rel="noopener noreferrer" className="text-hot-pink font-medium underline underline-offset-2">get directions</a>. Walk-ins are welcome too, subject to availability.</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-[1.1rem] flex-shrink-0">🅿️</span>
                  <p>{PARKING_NOTE}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Social proof right before the footer — last thing a hesitant
          booker sees. CTA hidden since we're already on the booking page. */}
      <Testimonials showCta={false} />

      {isAdLanding ? (
        <section className="px-4 pb-14 pt-4">
          <div className="container max-w-2xl">
            <div className="cta-gradient rounded-3xl p-8 md:p-12 text-center text-on-accent shadow-lg">
              <h2 className="font-display text-[1.4rem] md:text-[2.2rem] mb-3">{c.cta_title}</h2>
              <p className="text-[0.95rem] md:text-[1.05rem] mb-6 opacity-90 max-w-md mx-auto">{c.cta_text}</p>
              <a href="#book" className="inline-block bg-white text-ink font-semibold rounded-full px-8 py-3.5 hover:scale-[1.03] transition-transform">Book Your Slot</a>
              <p className="mt-6 text-[0.8rem] opacity-80">
                📍 <a href={STUDIO_MAPS_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Unit 3, The Barn, Market Place, Holt, NR25 6BW</a>
              </p>
            </div>
          </div>
        </section>
      ) : (
        <Footer />
      )}
    </>
  );
}
export default function BookingPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BookingPageInner />
    </Suspense>
  );
}
// unified booking
