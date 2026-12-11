import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase";
import EventDetailClient from "./EventDetailClient";
import { londonISODate } from "@/lib/time-slots";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageSkeleton from "@/components/PageSkeleton";

// Look up an event by slug first, then fall back to ID
async function getEvent(slugOrId: string) {
  // Try slug first
  const { data: bySlug } = await supabaseAdmin
    .from("special_events")
    .select("*")
    .eq("slug", slugOrId)
    .single();
  if (bySlug) return bySlug;

  // Fall back to ID
  const { data: byId } = await supabaseAdmin
    .from("special_events")
    .select("*")
    .eq("id", slugOrId)
    .single();
  return byId;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);

  if (!event) {
    return { title: "Event not found — The Slime Studio" };
  }

  return {
    title: `${event.title} — The Slime Studio`,
    description: event.description || "Special event at The Slime Studio",
    openGraph: {
      title: event.title,
      description: event.description || "Special event at The Slime Studio",
      images: event.image_url ? [{ url: event.image_url }] : undefined,
    },
  };
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);

  if (!event) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen grid place-items-center bg-cream px-4">
          <div className="text-center">
            <h1 className="font-display text-2xl text-ink mb-2">Event not found</h1>
            <p className="text-ink-soft mb-4">This event may have been removed.</p>
            <a href="/booking" className="text-sky-blue-light hover:underline">← Back to booking</a>
          </div>
        </div>
        <Footer />
      </>
    );
  }

  // Fetch upcoming instances
  const today = londonISODate();
  const { data: instances } = await supabaseAdmin
    .from("special_event_instances")
    .select("*")
    .eq("event_id", event.id)
    .gte("date", today)
    .eq("status", "open")
    .order("date", { ascending: true });

  // Fetch booking counts
  type InstanceRow = { id: string; date: string; start_time: string; status: string; capacity: number | null };
  const instanceIds = (instances || []).map((i: InstanceRow) => i.id);
  const bookingCounts: Record<string, number> = {};
  if (instanceIds.length > 0) {
    const { data: bookings } = await supabaseAdmin
      .from("special_event_bookings")
      .select("instance_id, quantity")
      .in("instance_id", instanceIds)
      .eq("payment_status", "paid");
    (bookings || []).forEach((b: { instance_id: string; quantity: number }) => {
      bookingCounts[b.instance_id] = (bookingCounts[b.instance_id] || 0) + b.quantity;
    });
  }

  const instancesWithCounts = ((instances || []) as InstanceRow[]).map((inst) => ({
    id: inst.id,
    date: inst.date,
    start_time: inst.start_time,
    status: inst.status,
    capacity: inst.capacity || event.capacity,
    booked_count: bookingCounts[inst.id] || 0,
    spots_remaining: (inst.capacity || event.capacity) - (bookingCounts[inst.id] || 0),
  }));

  // Event JSON-LD for the next few upcoming dates — lets Google show dates,
  // venue and price directly in search results.
  const eventSchema = {
    "@context": "https://schema.org",
    "@graph": instancesWithCounts.slice(0, 5).map((inst) => ({
      "@type": "Event",
      name: event.title,
      description: event.description || undefined,
      startDate: `${inst.date}T${inst.start_time}:00+00:00`,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: {
        "@type": "Place",
        name: "The Slime Studio",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Unit 3, The Barn, Market Place",
          addressLocality: "Holt",
          addressRegion: "Norfolk",
          postalCode: "NR25 6BW",
          addressCountry: "GB",
        },
      },
      image: event.image_url ? [event.image_url] : undefined,
      organizer: { "@type": "LocalBusiness", name: "The Slime Studio", url: "https://theslimestudio.co.uk" },
      offers: {
        "@type": "Offer",
        price: String(event.price),
        priceCurrency: "GBP",
        availability: inst.spots_remaining > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
        url: `https://theslimestudio.co.uk/events/${event.slug || event.id}`,
      },
    })),
  };

  return (
    <>
      <Navbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(eventSchema) }}
      />
      <Suspense fallback={<PageSkeleton />}>
        <EventDetailClient event={event} instances={instancesWithCounts} />
      </Suspense>
      <Footer />
    </>
  );
}
