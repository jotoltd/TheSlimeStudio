"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { useToast } from "@/components/Toast";
import {
  EBOOK_CONTENT_DEFAULTS,
  parseEbookArray,
  type EbookPerk,
  type EbookStep,
  type EbookCompareRow,
  type EbookFaq,
  type EbookPhoto,
} from "@/lib/ebook-content";

type EbookOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  total: number;
  payment_status: string;
  created_at: string;
};

type EbookData = {
  settings: Record<string, string>;
  stats: { total: number; paid: number; revenue: number };
  orders: EbookOrder[];
};

const DEFAULTS: Record<string, string> = {
  ebook_price: "19.99",
  ebook_tagline: "",
  ebook_cover_image: "/images/slime_mixing.jpg.jpeg",
  ebook_pdf_path: "slime-at-home-guide-x7k2.pdf",
};

export default function EbookAdminPage() {
  const [data, setData] = useState<EbookData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const { toast } = useToast();

  const [price, setPrice] = useState(DEFAULTS.ebook_price);
  const [tagline, setTagline] = useState("");
  const [coverImage, setCoverImage] = useState(DEFAULTS.ebook_cover_image);
  const [perks, setPerks] = useState<EbookPerk[]>(EBOOK_CONTENT_DEFAULTS.perks);
  const [steps, setSteps] = useState<EbookStep[]>(EBOOK_CONTENT_DEFAULTS.steps);
  const [compareRows, setCompareRows] = useState<EbookCompareRow[]>(EBOOK_CONTENT_DEFAULTS.compare);
  const [faqs, setFaqs] = useState<EbookFaq[]>(EBOOK_CONTENT_DEFAULTS.faqs);
  const [photos, setPhotos] = useState<EbookPhoto[]>(EBOOK_CONTENT_DEFAULTS.photos);
  const [savingContent, setSavingContent] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/admin/ebook");
    const d = await res.json();
    if (d.settings) {
      setData(d as EbookData);
      setPrice(d.settings.ebook_price || DEFAULTS.ebook_price);
      setTagline(d.settings.ebook_tagline || "");
      setCoverImage(d.settings.ebook_cover_image || DEFAULTS.ebook_cover_image);
      const s = d.settings;
      setPerks(parseEbookArray(s.ebook_perks, EBOOK_CONTENT_DEFAULTS.perks));
      setSteps(parseEbookArray(s.ebook_steps, EBOOK_CONTENT_DEFAULTS.steps));
      setCompareRows(parseEbookArray(s.ebook_compare, EBOOK_CONTENT_DEFAULTS.compare));
      setFaqs(parseEbookArray(s.ebook_faqs, EBOOK_CONTENT_DEFAULTS.faqs));
      setPhotos(parseEbookArray(s.ebook_photos, EBOOK_CONTENT_DEFAULTS.photos));
    }
    setLoading(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/admin/ebook", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entries: {
          ebook_price: price,
          ebook_tagline: tagline,
          ebook_cover_image: coverImage,
        },
      }),
    });
    const d = await res.json();
    if (res.ok) {
      toast("eBook settings saved", "success");
      load();
    } else {
      toast(d.error || "Save failed", "error");
    }
    setSaving(false);
  }

  async function saveContent(e: React.FormEvent) {
    e.preventDefault();
    setSavingContent(true);
    const res = await fetch("/api/admin/ebook", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entries: {
          ebook_perks: JSON.stringify(perks),
          ebook_steps: JSON.stringify(steps),
          ebook_compare: JSON.stringify(compareRows),
          ebook_faqs: JSON.stringify(faqs),
          ebook_photos: JSON.stringify(photos),
        },
      }),
    });
    const d = await res.json();
    if (res.ok) {
      toast("Sales page content saved", "success");
    } else {
      toast(d.error || "Save failed", "error");
    }
    setSavingContent(false);
  }

  function resetContent() {
    const d = EBOOK_CONTENT_DEFAULTS;
    setPerks(d.perks.map((p) => ({ ...p })));
    setSteps(d.steps.map((s) => ({ ...s })));
    setCompareRows(d.compare.map((r) => ({ ...r })));
    setFaqs(d.faqs.map((f) => ({ ...f })));
    setPhotos(d.photos.map((p) => ({ ...p })));
  }

  const inputCls = "w-full rounded-lg border border-ink/15 bg-pagebg px-3 py-2 text-[0.85rem] text-ink focus:outline-none focus:ring-2 focus:ring-sky-blue-light";

  async function uploadPdf(file: File) {
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/admin/ebook", { method: "POST", body: form });
    const d = await res.json();
    if (res.ok) {
      toast(`New PDF uploaded — ${d.path}`, "success");
      load();
    } else {
      toast(d.error || "Upload failed", "error");
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  const statusColors: Record<string, string> = {
    paid: "bg-green-100 text-green-700",
    pending: "bg-amber-100 text-amber-700",
    expired: "bg-gray-100 text-gray-500",
    refunded: "bg-red-100 text-red-700",
    refund_pending: "bg-orange-100 text-orange-700",
    cancelled: "bg-gray-100 text-gray-500",
  };

  return (
    <div className="py-8 md:py-10 px-5 md:px-10">
      <PageHeader title="eBook" subtitle="The Slime Studio at Home Guide — pricing, cover, PDF and sales." />

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-[20px] p-5 shadow-sm">
          <div className="text-[0.7rem] text-ink-soft uppercase tracking-wider mb-1">Total Sales</div>
          <div className="font-display text-[1.5rem]">{loading ? "--" : data?.stats.total ?? 0}</div>
        </div>
        <div className="bg-white rounded-[20px] p-5 shadow-sm">
          <div className="text-[0.7rem] text-ink-soft uppercase tracking-wider mb-1">Paid</div>
          <div className="font-display text-[1.5rem]">{loading ? "--" : data?.stats.paid ?? 0}</div>
        </div>
        <div className="bg-white rounded-[20px] p-5 shadow-sm">
          <div className="text-[0.7rem] text-ink-soft uppercase tracking-wider mb-1">Revenue</div>
          <div className="font-display text-[1.5rem]">£{loading ? "--" : (data?.stats.revenue ?? 0).toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-[20px] p-5 shadow-sm flex flex-col justify-center">
          <Link href="/dashboard/orders?kind=ebook" className="text-[0.85rem] font-semibold text-hot-pink hover:underline">
            Manage orders →
          </Link>
          <Link href="/ebook" target="_blank" className="text-[0.8rem] text-ink-soft hover:underline mt-1">
            View sales page ↗
          </Link>
        </div>
      </div>

      {/* Recent orders */}
      <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-[1.15rem]">Recent eBook Orders</h2>
          <Link href="/dashboard/orders?kind=ebook" className="text-[0.8rem] font-semibold text-hot-pink hover:underline">
            View all orders →
          </Link>
        </div>
        {loading ? (
          <div className="text-center py-8 text-ink-soft text-[0.9rem]">Loading…</div>
        ) : !data || data.orders.length === 0 ? (
          <div className="text-center py-8 text-ink-soft text-[0.9rem]">No eBook orders yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="text-left text-[0.75rem] text-ink-soft uppercase tracking-wider">
                  <th className="pb-3 pr-4">Order</th>
                  <th className="pb-3 pr-4">Customer</th>
                  <th className="pb-3 pr-4">Total</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.slice(0, 15).map((o) => (
                  <tr key={o.id} className="border-t border-ink/[0.08]">
                    <td className="py-3 pr-4 text-[0.85rem] font-medium">{o.order_number}</td>
                    <td className="py-3 pr-4 text-[0.85rem]">
                      <div>{o.customer_name}</div>
                      <div className="text-[0.75rem] text-ink-soft">{o.customer_email}</div>
                    </td>
                    <td className="py-3 pr-4 text-[0.85rem] font-medium">£{Number(o.total).toFixed(2)}</td>
                    <td className="py-3 pr-4">
                      <span className={`px-3 py-1 rounded-full text-[0.75rem] font-medium capitalize ${statusColors[o.payment_status] || "bg-gray-100 text-gray-500"}`}>
                        {o.payment_status === "refund_pending" ? "refund pending" : o.payment_status}
                      </span>
                    </td>
                    <td className="py-3 text-[0.8rem] text-ink-soft">
                      {new Date(o.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Settings toggle */}
      <button
        type="button"
        onClick={() => setShowSettings((v) => !v)}
        className="w-full bg-white rounded-[20px] p-5 shadow-sm flex items-center justify-between text-left hover:bg-ink/[0.02] transition-colors mb-8"
      >
        <div>
          <div className="font-display text-[1.05rem]">Edit eBook settings</div>
          <div className="text-[0.8rem] text-ink-soft mt-0.5">Price, tagline, cover, guide PDF and all sales page content</div>
        </div>
        <span className="text-ink-soft text-lg">{showSettings ? "−" : "+"}</span>
      </button>

      {showSettings && (
      <>
      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        {/* Settings */}
        <form onSubmit={save} className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm space-y-5">
          <h2 className="font-display text-[1.15rem]">Product Settings</h2>

          <div>
            <label className="block text-sm font-medium mb-1.5">Price (£)</label>
            <input
              type="number"
              step="0.01"
              min="0.5"
              max="999"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-xl border border-ink/15 bg-pagebg px-4 py-2.5 text-ink focus:outline-none focus:ring-2 focus:ring-sky-blue-light"
              required
            />
            <p className="text-[0.75rem] text-ink-soft mt-1">Charged server-side at checkout — the displayed price updates everywhere automatically.</p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Tagline</label>
            <textarea
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="The Slime Studio at Home Guide — every recipe, ingredient and pro tip…"
              className="w-full rounded-xl border border-ink/15 bg-pagebg px-4 py-2.5 text-ink focus:outline-none focus:ring-2 focus:ring-sky-blue-light resize-none"
            />
            <p className="text-[0.75rem] text-ink-soft mt-1">Shown under the headline on the sales page. Leave blank for the default.</p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Book cover image URL</label>
            <input
              type="text"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="/images/slime_mixing.jpg.jpeg"
              className="w-full rounded-xl border border-ink/15 bg-pagebg px-4 py-2.5 text-ink focus:outline-none focus:ring-2 focus:ring-sky-blue-light"
            />
            {coverImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverImage} alt="Cover preview" className="mt-2 h-20 rounded-lg object-cover ring-1 ring-ink/10" />
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-primary disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save Settings"}
          </button>
        </form>

        {/* PDF upload */}
        <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm space-y-4">
          <h2 className="font-display text-[1.15rem]">Guide PDF</h2>
          <p className="text-[0.85rem] text-ink-soft leading-relaxed">
            This is the file buyers receive by email after purchase. Upload a new version any time — new orders get the new file instantly; previous buyers keep their copy.
          </p>
          <div className="rounded-xl bg-ink/[0.03] px-4 py-3 text-[0.85rem]">
            <span className="text-ink-soft">Current file:</span>{" "}
            <code className="text-[0.8rem]">{data?.settings.ebook_pdf_path || DEFAULTS.ebook_pdf_path}</code>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadPdf(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="btn-secondary disabled:opacity-60"
          >
            {uploading ? "Uploading…" : "Upload new PDF"}
          </button>
          <p className="text-[0.75rem] text-ink-soft">PDF only, max 20MB. Stored privately — buyers only get it after paying.</p>
        </div>
      </div>

      {/* Sales page content */}
      <form onSubmit={saveContent} className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm mb-8 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-[1.15rem]">Sales Page Content</h2>
            <p className="text-[0.8rem] text-ink-soft mt-1">Everything on /ebook except the checkout itself. Use {"{price}"} in any text to insert the live price.</p>
          </div>
          <button type="button" onClick={resetContent} className="text-[0.8rem] text-ink-soft hover:text-hot-pink transition-colors shrink-0">
            Reset to defaults
          </button>
        </div>

        {/* Perks */}
        <div>
          <h3 className="font-display text-[1rem] mb-3">Perks grid ({perks.length})</h3>
          <div className="grid md:grid-cols-2 gap-3">
            {perks.map((p, i) => (
              <div key={i} className="rounded-xl border border-ink/[0.08] p-3 space-y-2">
                <div className="flex gap-2">
                  <input value={p.icon} onChange={(e) => setPerks(perks.map((x, j) => j === i ? { ...x, icon: e.target.value } : x))} className={`${inputCls} !w-14 text-center`} maxLength={4} title="Icon" />
                  <input value={p.title} onChange={(e) => setPerks(perks.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} className={inputCls} placeholder="Title" />
                </div>
                <textarea value={p.desc} onChange={(e) => setPerks(perks.map((x, j) => j === i ? { ...x, desc: e.target.value } : x))} className={`${inputCls} resize-none`} rows={2} placeholder="Description" />
              </div>
            ))}
          </div>
        </div>

        {/* Steps */}
        <div>
          <h3 className="font-display text-[1rem] mb-3">How it works steps ({steps.length})</h3>
          <div className="grid md:grid-cols-3 gap-3">
            {steps.map((s, i) => (
              <div key={i} className="rounded-xl border border-ink/[0.08] p-3 space-y-2">
                <div className="flex gap-2">
                  <input value={s.icon} onChange={(e) => setSteps(steps.map((x, j) => j === i ? { ...x, icon: e.target.value } : x))} className={`${inputCls} !w-14 text-center`} maxLength={4} title="Icon" />
                  <input value={s.title} onChange={(e) => setSteps(steps.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} className={inputCls} placeholder="Title" />
                </div>
                <textarea value={s.desc} onChange={(e) => setSteps(steps.map((x, j) => j === i ? { ...x, desc: e.target.value } : x))} className={`${inputCls} resize-none`} rows={2} placeholder="Description (use {price})" />
              </div>
            ))}
          </div>
        </div>

        {/* Compare table */}
        <div>
          <h3 className="font-display text-[1rem] mb-3">eBook vs session comparison ({compareRows.length})</h3>
          <div className="space-y-2">
            {compareRows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr] gap-2 items-center">
                <input value={r.label} onChange={(e) => setCompareRows(compareRows.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} className={inputCls} placeholder="Label" />
                <input value={r.ebook} onChange={(e) => setCompareRows(compareRows.map((x, j) => j === i ? { ...x, ebook: e.target.value } : x))} className={inputCls} placeholder="eBook" />
                <input value={r.session} onChange={(e) => setCompareRows(compareRows.map((x, j) => j === i ? { ...x, session: e.target.value } : x))} className={inputCls} placeholder="Session" />
              </div>
            ))}
          </div>
        </div>

        {/* FAQs */}
        <div>
          <h3 className="font-display text-[1rem] mb-3">FAQs ({faqs.length})</h3>
          <div className="space-y-3">
            {faqs.map((f, i) => (
              <div key={i} className="rounded-xl border border-ink/[0.08] p-3 space-y-2">
                <input value={f.q} onChange={(e) => setFaqs(faqs.map((x, j) => j === i ? { ...x, q: e.target.value } : x))} className={inputCls} placeholder="Question" />
                <textarea value={f.a} onChange={(e) => setFaqs(faqs.map((x, j) => j === i ? { ...x, a: e.target.value } : x))} className={`${inputCls} resize-none`} rows={2} placeholder="Answer" />
              </div>
            ))}
          </div>
        </div>

        {/* Photos */}
        <div>
          <h3 className="font-display text-[1rem] mb-3">Gallery photos ({photos.length})</h3>
          <div className="space-y-2">
            {photos.map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr] gap-2 items-center">
                <input value={p.src} onChange={(e) => setPhotos(photos.map((x, j) => j === i ? { ...x, src: e.target.value } : x))} className={inputCls} placeholder="Image path or URL" />
                <input value={p.alt} onChange={(e) => setPhotos(photos.map((x, j) => j === i ? { ...x, alt: e.target.value } : x))} className={inputCls} placeholder="Alt text" />
              </div>
            ))}
          </div>
          <p className="text-[0.75rem] text-ink-soft mt-2">Layout sizes are fixed per position — swap the image, not the order.</p>
        </div>

        <button type="submit" disabled={savingContent} className="btn-primary disabled:opacity-60">
          {savingContent ? "Saving…" : "Save Page Content"}
        </button>
      </form>

      </>
      )}
    </div>
  );
}
