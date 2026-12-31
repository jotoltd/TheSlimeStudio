"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type AutoStep = {
  delayHours: number; subject: string; heading: string; body: string;
  ctaText?: string; ctaUrl?: string; mintCode?: boolean; enabled?: boolean;
  sent: number; opens: number; clicks: number;
};
type Automation = {
  key: string; name: string; description: string; enabled: boolean; steps: AutoStep[];
};
type CampaignRow = {
  id: string; name: string; subject: string; audience: string;
  status: string; total: number; sent: number; failed: number;
  createdAt: string; stats?: { opens: number; clicks: number; bounces: number };
};
type EmailStats = {
  configured: boolean; domainStatus: string;
  sent30: number; failed30: number; monthCount: number; todayCount: number;
  monthQuota: number | null; dayQuota: number | null;
  byType: Record<string, { sent: number; failed: number }>;
};
type LogRow = {
  id: string; recipient: string; subject: string; type: string; status: string; created_at: string;
};

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "campaigns", label: "Campaigns" },
  { id: "automations", label: "Automations" },
  { id: "audience", label: "Audience" },
  { id: "templates", label: "Templates" },
  { id: "logs", label: "Logs" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const TYPE_LABELS: Record<string, string> = {
  booking_confirmation: "Booking confirmations",
  order_confirmation: "Order confirmations",
  event_confirmation: "Event confirmations",
  cancellation: "Cancellations",
  verification: "Verification emails",
  password_reset: "Password resets",
  spin_prize: "Spin/pressie prizes",
  campaign: "Campaign sends",
  ebook: "eBook sales",
  gift_card: "Gift cards",
  verify_email: "Email verification",
  auto_welcome: "Welcome series",
  auto_review: "Review requests",
  auto_abandoned_form: "Abandoned form",
  abandoned_checkout: "Abandoned checkout",
  winback: "Win-back",
  test: "Tests",
};
// Resend webhook engagement events (opens/clicks/delivered/bounces) are stored
// as their own rows — they're stats, not sends, so keep them out of the log.
const ENGAGEMENT_RE = /^(?:(?:campaign|auto)_(?:delivered|open|click|bounce|complaint)(?::|$)|(?:delivered|open|click|bounce|complaint)$)/;

const typeLabel = (t: string) => {
  if (t.startsWith("campaign:")) return "Campaign sends";
  if (ENGAGEMENT_RE.test(t)) return "Engagement (not a send)";
  if (t.startsWith("auto_")) {
    const base = t.split("_").slice(0, 3).join("_");
    return TYPE_LABELS[base] || t;
  }
  if (/^campaign_(open|click|bounce|complaint)/.test(t)) return "Campaign engagement";
  return TYPE_LABELS[t] || t;
};

const fmtWhen = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

export default function EmailHubPage() {
  const [tab, setTab] = useState<TabId>("overview");
  const [stats, setStats] = useState<EmailStats | null>(null);
  const [autos, setAutos] = useState<Automation[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [segments, setSegments] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [unsubscribed, setUnsubscribed] = useState(0);
  const [subscribers, setSubscribers] = useState(0);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [logFilter, setLogFilter] = useState("");
  const [msg, setMsg] = useState("");
  const [draftsPending, setDraftsPending] = useState(0);
  const [testSending, setTestSending] = useState<string | null>(null);
  const [editAuto, setEditAuto] = useState<string | null>(null);
  const [draft, setDraft] = useState<Automation | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [em, au, ca, su, lo] = await Promise.all([
      fetch("/api/admin/emails").then((r) => r.json()),
      fetch("/api/admin/automations").then((r) => r.json()),
      fetch("/api/admin/campaigns").then((r) => r.json()),
      fetch("/api/admin/subscribers").then((r) => r.json()),
      fetch("/api/admin/email-logs?limit=150").then((r) => r.json()),
    ]);
    if (em?.configured !== undefined) setStats(em);
    if (au?.automations) setAutos(au.automations);
    if (au?.draftsPending != null) setDraftsPending(au.draftsPending);
    if (ca?.campaigns) {
      setCampaigns(ca.campaigns);
      setSegments(ca.segments || {});
      setCounts(ca.counts || {});
      setUnsubscribed(ca.unsubscribed || 0);
    }
    if (su?.subscribers) setSubscribers(su.subscribers.length);
    if (lo?.logs) setLogs((lo.logs as LogRow[]).filter((l) => !ENGAGEMENT_RE.test(l.type || "")));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function toggleAutomation(a: Automation) {
    setAutos((prev) => prev.map((x) => (x.key === a.key ? { ...x, enabled: !x.enabled } : x)));
    await fetch("/api/admin/automations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: a.key, enabled: !a.enabled }),
    });
  }

  async function sendTest(key: string, step: number) {
    const id = `${key}:${step}`;
    setTestSending(id);
    const res = await fetch("/api/admin/automations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test", key, step }),
    });
    setTestSending(null);
    setMsg(res.ok ? "Test email sent — check your inbox." : "Test send failed.");
    setTimeout(() => setMsg(""), 3000);
  }

  function startEdit(a: Automation) {
    setDraft(JSON.parse(JSON.stringify(a)));
    setEditAuto(a.key);
  }

  async function saveAutomation() {
    if (!draft) return;
    setSaving(true);
    const res = await fetch("/api/admin/automations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: draft.key, enabled: draft.enabled, steps: draft.steps }),
    });
    setSaving(false);
    if (res.ok) {
      setMsg("Automation saved.");
      setEditAuto(null);
      setDraft(null);
      load();
    } else {
      setMsg("Save failed — try again.");
    }
    setTimeout(() => setMsg(""), 3000);
  }

  const card = "bg-white rounded-2xl border border-slate-200 p-5";
  const input = "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-pink-400";
  const label = "block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1";

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Email Hub</h1>
          <p className="text-sm text-slate-500 mt-1">Campaigns, automations, audience and delivery — one place.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/dashboard/campaigns" className="text-sm font-semibold text-pink-600 hover:underline">New campaign →</Link>
          <Link href="/dashboard/subscribers" className="text-sm font-semibold text-pink-600 hover:underline">Subscribers →</Link>
        </div>
      </div>

      <div className="flex gap-1 mb-6 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors ${
              tab === t.id ? "border-pink-500 text-pink-600" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && <div className="mb-4 text-sm font-semibold text-green-600">{msg}</div>}

      {/* ---------------- Overview ---------------- */}
      {tab === "overview" && stats && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className={card}>
            <p className="text-xs font-semibold text-slate-400 uppercase">Resend</p>
            <p className={`text-lg font-bold mt-1 ${stats.configured ? "text-green-600" : "text-red-500"}`}>
              {stats.configured ? `Connected · ${stats.domainStatus}` : "Not configured"}
            </p>
          </div>
          <div className={card}>
            <p className="text-xs font-semibold text-slate-400 uppercase">Sent today</p>
            <p className="text-lg font-bold mt-1 text-slate-800">
              {stats.todayCount}
              {stats.dayQuota != null && <span className="text-sm font-normal text-slate-400"> / {stats.dayQuota} daily</span>}
            </p>
          </div>
          <div className={card}>
            <p className="text-xs font-semibold text-slate-400 uppercase">Sent this month</p>
            <p className="text-lg font-bold mt-1 text-slate-800">
              {stats.monthCount}
              {stats.monthQuota != null && <span className="text-sm font-normal text-slate-400"> / {stats.monthQuota}</span>}
            </p>
          </div>
          <div className={card}>
            <p className="text-xs font-semibold text-slate-400 uppercase">Last 30 days</p>
            <p className="text-lg font-bold mt-1 text-slate-800">
              {stats.sent30} sent <span className="text-sm font-normal text-slate-400">· {stats.failed30} failed</span>
            </p>
          </div>

          <div className={`${card} md:col-span-2`}>
            <p className="text-xs font-semibold text-slate-400 uppercase mb-3">Automations</p>
            <div className="space-y-2">
              {autos.map((a) => (
                <div key={a.key} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700">{a.name}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${a.enabled ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                    {a.enabled ? "ON" : "OFF"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className={`${card} md:col-span-2`}>
            <p className="text-xs font-semibold text-slate-400 uppercase mb-3">Sends by type (30d)</p>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {Object.entries(stats.byType)
                .sort((a, b) => b[1].sent - a[1].sent)
                .map(([type, v]) => (
                  <div key={type} className="flex justify-between text-sm">
                    <span className="text-slate-600 truncate mr-3">{typeLabel(type)}</span>
                    <span className="text-slate-800 font-semibold whitespace-nowrap">
                      {v.sent} <span className="text-slate-400 font-normal">{v.failed ? `· ${v.failed} failed` : ""}</span>
                    </span>
                  </div>
                ))}
              {Object.keys(stats.byType).length === 0 && <p className="text-sm text-slate-400">No sends logged yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Campaigns ---------------- */}
      {tab === "campaigns" && (
        <div className={card}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-slate-800">Campaigns</h2>
            <Link href="/dashboard/campaigns" className="text-sm font-semibold text-pink-600 hover:underline">Compose new →</Link>
          </div>
          {campaigns.length === 0 ? (
            <p className="text-sm text-slate-500">No campaigns yet — compose your first one to reach your audience.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400 uppercase border-b border-slate-100">
                    <th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Audience</th>
                    <th className="py-2 pr-4">Status</th><th className="py-2 pr-4">Sent</th>
                    <th className="py-2 pr-4">Opens</th><th className="py-2 pr-4">Clicks</th>
                    <th className="py-2">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => (
                    <tr key={c.id} className="border-b border-slate-50">
                      <td className="py-2.5 pr-4 font-semibold text-slate-700">{c.name}</td>
                      <td className="py-2.5 pr-4 text-slate-500">{segments[c.audience] || c.audience}</td>
                      <td className="py-2.5 pr-4">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          c.status === "sent" ? "bg-green-100 text-green-700" : c.status === "sending" ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"
                        }`}>{c.status}</span>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">{c.sent}/{c.total}</td>
                      <td className="py-2.5 pr-4 text-slate-600">{c.stats?.opens || 0}</td>
                      <td className="py-2.5 pr-4 text-slate-600">{c.stats?.clicks || 0}</td>
                      <td className="py-2.5 text-slate-500">{fmtWhen(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---------------- Automations ---------------- */}
      {tab === "automations" && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            These emails send themselves on a schedule — toggles apply within a minute, copy changes apply to the next send.
            Step delays are hours after the trigger (signup, visit end, or abandonment).
          </p>
          {autos.map((a) => (
            <div key={a.key} className={card}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-bold text-slate-800">{a.name}</h3>
                  <p className="text-sm text-slate-500 mt-0.5">{a.description}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => toggleAutomation(a)}
                    className={`relative w-12 h-6 rounded-full transition-colors ${a.enabled ? "bg-green-500" : "bg-slate-300"}`}
                    aria-label={`Toggle ${a.name}`}
                  >
                    <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${a.enabled ? "left-[26px]" : "left-0.5"}`} />
                  </button>
                  <button onClick={() => (editAuto === a.key ? setEditAuto(null) : startEdit(a))} className="text-sm font-semibold text-pink-600 hover:underline">
                    {editAuto === a.key ? "Close" : "Edit"}
                  </button>
                </div>
              </div>

              {!a.enabled && <p className="text-xs text-slate-400 mt-2">Disabled — no emails will send.</p>}
              {a.key === "abandoned_form" && (
                <p className="text-xs text-slate-500 mt-2">
                  {draftsPending > 0 ? <span className="font-bold text-amber-600">{draftsPending} draft{draftsPending === 1 ? "" : "s"} waiting for a nudge</span> : "No drafts waiting right now."}
                </p>
              )}

              {editAuto === a.key && draft ? (
                <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                  {draft.steps.map((s, i) => (
                    <div key={i} className="bg-slate-50 rounded-xl p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-400 uppercase">Step {i + 1} · sends {s.delayHours}h after trigger · {s.sent} sent · {s.opens} opens · {s.clicks} clicks (30d)</p>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                          <input
                            type="checkbox"
                            checked={s.enabled !== false}
                            onChange={(e) => setDraft({ ...draft, steps: draft.steps.map((x, j) => j === i ? { ...x, enabled: e.target.checked } : x) })}
                            className="accent-pink-500"
                          />
                          Send
                        </label>
                        <button
                          onClick={() => sendTest(draft.key, i)}
                          disabled={testSending === `${draft.key}:${i}`}
                          className="text-xs font-semibold text-pink-600 hover:underline disabled:opacity-50"
                        >
                          {testSending === `${draft.key}:${i}` ? "Sending…" : "Send test →"}
                        </button>
                      </div>
                      <div className="grid md:grid-cols-2 gap-2">
                        <div>
                          <label className={label}>Delay (hours)</label>
                          <input className={input} type="number" min={0} value={s.delayHours}
                            onChange={(e) => setDraft({ ...draft, steps: draft.steps.map((x, j) => j === i ? { ...x, delayHours: Number(e.target.value) } : x) })} />
                        </div>
                        <div>
                          <label className={label}>Subject</label>
                          <input className={input} value={s.subject}
                            onChange={(e) => setDraft({ ...draft, steps: draft.steps.map((x, j) => j === i ? { ...x, subject: e.target.value } : x) })} />
                        </div>
                      </div>
                      <div>
                        <label className={label}>Heading</label>
                        <input className={input} value={s.heading}
                          onChange={(e) => setDraft({ ...draft, steps: draft.steps.map((x, j) => j === i ? { ...x, heading: e.target.value } : x) })} />
                      </div>
                      <div>
                        <label className={label}>Body (blank line = new paragraph · {"{{name}}"} inserts their name)</label>
                        <textarea className={`${input} min-h-28`} value={s.body}
                          onChange={(e) => setDraft({ ...draft, steps: draft.steps.map((x, j) => j === i ? { ...x, body: e.target.value } : x) })} />
                      </div>
                      <div className="grid md:grid-cols-2 gap-2">
                        <div>
                          <label className={label}>Button text</label>
                          <input className={input} value={s.ctaText || ""}
                            onChange={(e) => setDraft({ ...draft, steps: draft.steps.map((x, j) => j === i ? { ...x, ctaText: e.target.value } : x) })} />
                        </div>
                        <div>
                          <label className={label}>Button URL</label>
                          <input className={input} value={s.ctaUrl || ""}
                            onChange={(e) => setDraft({ ...draft, steps: draft.steps.map((x, j) => j === i ? { ...x, ctaUrl: e.target.value } : x) })} />
                        </div>
                      </div>
                      {s.mintCode && <p className="text-xs text-slate-400">This step mints a unique 10% discount code per recipient.</p>}
                    </div>
                  ))}
                  <div className="flex gap-3">
                    <button onClick={saveAutomation} disabled={saving} className="bg-pink-500 hover:bg-pink-600 disabled:opacity-50 text-white font-bold px-5 py-2 rounded-xl text-sm">
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                    <button onClick={() => { setEditAuto(null); setDraft(null); }} className="text-sm font-semibold text-slate-500 hover:underline">Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {a.steps.map((s, i) => (
                    <div key={i} className="flex items-center gap-3 text-sm">
                      <span className="text-xs font-bold text-slate-400 w-20 shrink-0">+{s.delayHours}h</span>
                      <span className="text-slate-700 truncate flex-1">{s.subject}{s.enabled === false && <span className="ml-2 text-xs font-bold text-slate-400">(off)</span>}</span>
                      <span className="text-xs text-slate-400 whitespace-nowrap">{s.sent} sent{s.opens ? ` · ${s.opens}✉` : ""}{s.clicks ? ` · ${s.clicks}↗` : ""}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ---------------- Audience ---------------- */}
      {tab === "audience" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className={card}>
            <h2 className="font-bold text-slate-800 mb-1">Segments</h2>
            <p className="text-sm text-slate-500 mb-4">Pick one of these when composing a campaign.</p>
            <div className="space-y-2">
              {Object.entries(segments).map(([key, label]) => (
                <div key={key} className="flex justify-between items-center text-sm border-b border-slate-50 pb-2">
                  <span className="text-slate-700">{label}</span>
                  <span className="font-bold text-slate-800">{counts[key] ?? "…"}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div className={card}>
              <h2 className="font-bold text-slate-800">Lists</h2>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-600">Paying subscribers</span><span className="font-bold">{subscribers}</span></div>
                <div className="flex justify-between"><span className="text-slate-600">Unsubscribed</span><span className="font-bold">{unsubscribed}</span></div>
                <div className="flex justify-between"><span className="text-slate-600">Registered accounts</span><span className="font-bold">{counts.accounts ?? "…"}</span></div>
              </div>
              <Link href="/dashboard/subscribers" className="inline-block mt-4 text-sm font-semibold text-pink-600 hover:underline">Manage subscribers →</Link>
            </div>
            <div className={card}>
              <h2 className="font-bold text-slate-800">How targeting works</h2>
              <ul className="mt-2 text-sm text-slate-600 space-y-1.5 list-disc pl-5">
                <li>Segments are built live from bookings, gift cards, event bookings and accounts.</li>
                <li>Anyone who unsubscribes is excluded automatically — campaigns and automations both respect it.</li>
                <li>Every campaign email carries UTM tags so you can see which emails drive bookings in GA4.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Templates ---------------- */}
      {tab === "templates" && (
        <div className={card}>
          <h2 className="font-bold text-slate-800">Transactional templates</h2>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            Wording for booking confirmations, cancellations, event emails, order confirmations and more —
            these go to every customer, so keep them warm but accurate.
          </p>
          <Link href="/dashboard/email-logs" className="inline-block bg-pink-500 hover:bg-pink-600 text-white font-bold px-5 py-2.5 rounded-xl text-sm">
            Edit templates →
          </Link>
          <p className="text-xs text-slate-400 mt-3">Automation email copy is edited per-automation in the Automations tab.</p>
        </div>
      )}

      {/* ---------------- Logs ---------------- */}
      {tab === "logs" && (
        <div className={card}>
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="font-bold text-slate-800">Recent sends</h2>
            <select className={`${input} !w-auto`} value={logFilter} onChange={(e) => setLogFilter(e.target.value)}>
              <option value="">All types</option>
              {Array.from(new Set(logs.map((l) => l.type))).sort().map((t) => (
                <option key={t} value={t}>{typeLabel(t)} ({t})</option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400 uppercase border-b border-slate-100">
                  <th className="py-2 pr-4">When</th><th className="py-2 pr-4">To</th>
                  <th className="py-2 pr-4">Subject</th><th className="py-2 pr-4">Type</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.filter((l) => !logFilter || l.type === logFilter).map((l) => (
                  <tr key={l.id} className="border-b border-slate-50">
                    <td className="py-2 pr-4 text-slate-500 whitespace-nowrap">{fmtWhen(l.created_at)}</td>
                    <td className="py-2 pr-4 text-slate-700">{l.recipient}</td>
                    <td className="py-2 pr-4 text-slate-600 max-w-xs truncate">{l.subject}</td>
                    <td className="py-2 pr-4 text-slate-500">{typeLabel(l.type)}</td>
                    <td className="py-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${l.status === "sent" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{l.status}</span>
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">No emails logged yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
