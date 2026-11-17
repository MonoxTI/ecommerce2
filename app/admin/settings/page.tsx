"use client";
// app/admin/settings/page.tsx — shut the site down temporarily
import { useEffect, useState } from "react";

export default function AdminSettingsPage() {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [note, setNote]       = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings", { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (j?.data) { setEnabled(!!j.data.enabled); setMessage(j.data.message ?? ""); } })
      .finally(() => setLoading(false));
  }, []);

  async function save(nextEnabled: boolean) {
    if (nextEnabled && !confirm("Close the website to customers?\n\nVisitors will see the under-construction page and cannot order or book. You can still use /admin.")) return;
    setSaving(true); setNote(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: nextEnabled, message }),
    });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setNote({ kind: "err", text: j.error ?? "Could not save" });
    setEnabled(!!j.data.enabled); setMessage(j.data.message);
    setNote({ kind: "ok", text: nextEnabled ? "The site is now CLOSED to customers." : "The site is now OPEN." });
  }

  if (loading) return <div className="h-40 bg-white border border-black/10 animate-pulse" />;

  return (
    <div className="font-cormorant max-w-2xl pb-8">
      <p className="text-black text-xs tracking-[0.2em] uppercase font-medium mb-1">Admin</p>
      <h1 className="font-playfair text-3xl md:text-4xl text-black font-semibold mb-6">Settings</h1>

      <div className={`border p-5 md:p-6 bg-white ${enabled ? "border-red-300" : "border-black/10"}`}>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-lg text-black font-semibold">Maintenance mode</h2>
            <p className="text-[#666] text-sm mt-1 max-w-md">
              When on, customers see an “under construction” page and cannot order or book. Admins can still log in and use the admin panel.
            </p>
          </div>
          <span className={`text-xs tracking-widest uppercase px-3 py-1.5 border ${enabled ? "border-red-300 text-red-600 bg-red-50" : "border-green-300 text-green-700 bg-green-50"}`}>
            {enabled ? "Site closed" : "Site open"}
          </span>
        </div>

        <label className="block text-[#666] text-xs tracking-widest uppercase mt-5 mb-1.5">Message shown to visitors</label>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={300}
          placeholder="We're under construction. We'll be back soon — thank you for your patience."
          className="w-full bg-[#F8F8F8] border border-black/10 text-black px-3 py-2 text-sm outline-none focus:border-black resize-none" />

        {note && (
          <p className={`mt-3 text-sm ${note.kind === "ok" ? "text-green-700" : "text-red-600"}`}>{note.text}</p>
        )}

        <div className="flex gap-3 mt-5 flex-wrap">
          {!enabled ? (
            <button onClick={() => save(true)} disabled={saving}
              className="bg-black text-white px-6 py-2.5 text-xs tracking-[0.15em] uppercase hover:opacity-80 disabled:opacity-50">
              {saving ? "Saving…" : "Close the site"}
            </button>
          ) : (
            <>
              <button onClick={() => save(false)} disabled={saving}
                className="bg-black text-white px-6 py-2.5 text-xs tracking-[0.15em] uppercase hover:opacity-80 disabled:opacity-50">
                {saving ? "Saving…" : "Open the site"}
              </button>
              <button onClick={() => save(true)} disabled={saving}
                className="border border-black/30 text-black px-6 py-2.5 text-xs tracking-[0.15em] uppercase hover:border-black disabled:opacity-50">
                Update message
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}