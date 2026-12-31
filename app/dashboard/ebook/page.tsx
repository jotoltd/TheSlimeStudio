"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { useToast } from "@/components/Toast";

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

      {/* Recent orders */}
      <div className="bg-white rounded-[20px] p-6 md:p-8 shadow-sm">
        <h2 className="font-display text-[1.15rem] mb-4">Recent eBook Orders</h2>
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
    </div>
  );
}
