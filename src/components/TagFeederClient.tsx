"use client";

import { useState, useEffect, useCallback } from "react";
import { PinGate } from "@/components/tekron/PinGate";
import { EVENT_LABELS, ntag213PayloadBytes, type TagFeederTeamRow } from "@/lib/tekron/types";

export function TagFeederClient({
  initialAuthenticated,
  initialOperator,
}: {
  initialAuthenticated: boolean;
  initialOperator: string | null;
}) {
  const [authed, setAuthed] = useState(initialAuthenticated);
  const [operator, setOperator] = useState<string>(initialOperator ?? "");
  const [query, setQuery] = useState("");
  const [teams, setTeams] = useState<TagFeederTeamRow[]>([]);
  const [selected, setSelected] = useState<TagFeederTeamRow | null>(null);
  const [uid, setUid] = useState("");
  const [deviceId, setDeviceId] = useState("desk-writer-1");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadTeams = useCallback(async (q: string) => {
    const res = await fetch(`/api/teams?q=${encodeURIComponent(q)}`);
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setOperator(data.operator_name ?? "");
      setTeams(data.teams ?? []);
    }
  }, []);

  useEffect(() => {
    if (authed) loadTeams(query);
  }, [authed, query, loadTeams]);

  if (!authed) {
    return (
      <PinGate
        title="Tag-Feeder Branch"
        subtitle="Enter your personal 6-digit holder PIN to search teams and bind NTAG213 tags."
        accentClass="bg-teal-600 hover:bg-teal-500"
        onSuccess={() => setAuthed(true)}
      />
    );
  }

  async function bindTag() {
    if (!selected) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/rfid/write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: selected.team_id,
          uid: uid.trim().toUpperCase(),
          device_id: deviceId.trim(),
          team_name: selected.team_name,
          leader_name: selected.leader_name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(`Error: ${data.error ?? "Failed to bind tag"}`);
      } else {
        setStatusMsg(`TAG_WRITTEN ✓ ${selected.team_name} bound to UID ${data.uid} (${data.bytes} B).`);
        setUid("");
        loadTeams(query);
      }
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthed(false);
  }

  const byteCount = selected ? ntag213PayloadBytes(selected.team_name, selected.leader_name) : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-teal-900/60 bg-slate-900 px-6 py-4 flex items-center justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-teal-400">
            Tekron 3.0 &bull; 8th Site (Zero-PII Branch)
          </div>
          <h1 className="text-xl font-bold">Tag-Feeder Desk</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-300">
            Operator: {operator || "Desk"}
          </span>
          <button onClick={logout} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs hover:bg-slate-700">
            Lock
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl p-6 grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-4">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by team code, team name, or leader name…"
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-teal-500"
          />
          <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
            {teams.map((t) => (
              <button
                key={t.team_id}
                onClick={() => {
                  setSelected(t);
                  setStatusMsg(null);
                }}
                className={`w-full text-left rounded-xl border p-4 transition ${
                  selected?.team_id === t.team_id
                    ? "border-teal-500 bg-teal-950/30"
                    : "border-slate-800 bg-slate-900 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white">{t.team_name}</div>
                    <div className="text-xs text-slate-400">
                      <span className="font-mono">{t.team_code}</span> &bull; Leader: {t.leader_name}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      t.tag_uid ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"
                    }`}
                  >
                    {t.tag_uid ? "TAGGED" : "NEEDS TAG"}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {t.event_slugs.map((slug) => (
                    <span key={slug} className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                      {EVENT_LABELS[slug] ?? slug}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>

        <aside className="lg:col-span-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 sticky top-6">
            <h2 className="text-lg font-bold">Write &amp; Bind NTAG213</h2>
            {!selected ? (
              <p className="text-sm text-slate-400">Select a team on the left to prepare its tag payload.</p>
            ) : (
              <>
                <div className="rounded-lg bg-slate-950 p-3 text-xs space-y-1">
                  <div><span className="text-slate-400">Team:</span> <strong>{selected.team_name}</strong> ({selected.team_code})</div>
                  <div><span className="text-slate-400">Leader:</span> <strong>{selected.leader_name}</strong></div>
                  <div>
                    <span className="text-slate-400">Payload Size:</span>{" "}
                    <span className={`font-mono font-bold ${byteCount <= 120 ? "text-emerald-400" : "text-red-400"}`}>
                      {byteCount} / 120 bytes
                    </span>
                  </div>
                  {selected.tag_uid && (
                    <div className="text-emerald-400 font-mono">Current UID: {selected.tag_uid}</div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold uppercase text-slate-400">Desk Reader Device ID</label>
                  <input
                    value={deviceId}
                    onChange={(e) => setDeviceId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold uppercase text-slate-400">7-Byte Tag UID (Hex)</label>
                  <input
                    value={uid}
                    onChange={(e) => setUid(e.target.value.replace(/[^0-9a-fA-F]/g, "").toUpperCase().slice(0, 20))}
                    placeholder="04A1B2C3D4E5F6"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono tracking-wider"
                  />
                </div>

                <button
                  onClick={bindTag}
                  disabled={saving || uid.length < 8 || byteCount > 120}
                  className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {saving ? "Binding…" : "Confirm Tag Written & Lock UID"}
                </button>

                {statusMsg && (
                  <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 p-3 text-xs text-teal-200">
                    {statusMsg}
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
