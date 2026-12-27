"use client";

import { useState, useEffect, useCallback } from "react";
import { PinGate } from "@/components/tekron/PinGate";
import { TekronCard3D } from "@/components/tekron/TekronCard3D";
import { TekronCoreScene3D } from "@/components/tekron/TekronCoreScene3D";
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
        subtitle="Enter your personal 6-digit holder PIN to search teams and bind NTAG213 NFC tags."
        accentHex="#2dd4bf"
        modelKind="nfc"
        badgeText="TEKRON 3.0 • NFC DESK"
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
    <div className="cyber-bg min-h-screen text-slate-100" style={{ "--tk-accent": "#14f1c5", "--tk-accent-glow": "rgba(20,241,197,0.22)" } as React.CSSProperties}>
      <header className="border-b border-teal-500/25 bg-slate-950/75 backdrop-blur-md px-6 py-4 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-teal-300">
            TEKRON 3.0 &bull; 8TH SITE &bull; ZERO-PII NFC DESK
          </div>
          <h1 className="text-xl font-black tracking-tight text-white">Tag-Feeder Desk</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-teal-400/40 bg-teal-500/10 px-3 py-1 font-mono text-[11px] font-bold text-teal-300">
            OP: {operator || "DESK"}
          </span>
          <button onClick={logout} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs font-bold hover:bg-slate-800 transition">
            LOCK
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-6 grid grid-cols-1 lg:grid-cols-5 gap-6">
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

        <aside className="lg:col-span-2 space-y-5 tk-perspective">
          <TekronCoreScene3D
            kind="nfc"
            accentHex="#2dd4bf"
            label="NTAG213_DOCK.3D"
            sublabel="DRAG TO ORBIT"
            height={185}
          />
          <TekronCard3D className="p-4 space-y-2" intensity={7} glowColor="rgba(45,212,191,0.24)">
            <div className="flex items-center justify-between font-terminal text-[10px] uppercase tracking-[0.18em] text-cyan-300 border-b border-purple-500/30 pb-1.5">
              <span>// NTAG213_STATUS.SYS</span>
              <span className="text-emerald-300">READY</span>
            </div>
            <div className="flex items-center justify-between text-xs font-terminal">
              <span className="text-violet-300">Safe Payload Limit:</span>
              <span className="text-white font-bold">120 BYTES</span>
            </div>
            <div className="h-2 w-full rounded bg-purple-950 overflow-hidden border border-purple-500/40">
              <div
                className="h-full transition-all"
                style={{
                  width: `${Math.min(100, Math.round((byteCount / 120) * 100))}%`,
                  backgroundColor: byteCount <= 120 ? "#22d3ee" : "#f43f5e",
                }}
              />
            </div>
            <div className="font-terminal text-[11px] text-violet-300/80">
              Zero PII mode: Team &amp; Leader only.
            </div>
          </TekronCard3D>
          <div className="cyber-card p-5 space-y-4 sticky top-24">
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
