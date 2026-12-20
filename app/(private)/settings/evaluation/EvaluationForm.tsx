"use client";

import { useState, useTransition } from "react";
import type { EvaluationSettings } from "@/lib/metrics/types";
import { updateEvaluationSettings } from "./actions";

export function EvaluationForm({ initial }: { initial: EvaluationSettings }) {
  const [isPending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const [weights, setWeights] = useState({ ...initial.weights });
  const [thresholds, setThresholds] = useState({
    onTrack: Math.round(initial.thresholds.onTrackSchedule * 100),
    attention: Math.round(initial.thresholds.needsAttentionSchedule * 100),
    freshness: initial.thresholds.freshnessHours
  });

  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  const sumOk = Math.abs(sum - 100) < 0.01;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateEvaluationSettings(fd);
      setMsg(res.ok ? { tone: "ok", text: "Settings saved — a new version is in effect." } : { tone: "err", text: res.error ?? "Failed." });
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset className="rounded-md border border-navy/10 bg-pure-white p-5">
        <legend className="px-2 font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.18em" }}>Component weights (sum = 100)</legend>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {(["completion", "schedule", "deadline", "milestone", "reporting"] as const).map(key => (
            <label key={key} className="block">
              <span className="font-label text-[11px] uppercase text-navy/60 capitalize" style={{ letterSpacing: "0.16em" }}>{key}</span>
              <input
                type="number"
                min={0} max={100} step={1}
                name={`w_${key}`}
                value={weights[key]}
                onChange={e => setWeights(w => ({ ...w, [key]: Number(e.target.value) }))}
                className="mt-2 w-full rounded-sm border border-navy/20 bg-ivory px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              />
            </label>
          ))}
        </div>
        <p className={`mt-3 text-xs ${sumOk ? "text-status-green" : "text-maroon"}`}>
          Sum: {sum}{sumOk ? " ✓" : " — must equal 100"}
        </p>
      </fieldset>

      <fieldset className="rounded-md border border-navy/10 bg-pure-white p-5">
        <legend className="px-2 font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.18em" }}>Thresholds</legend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label>
            <span className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>On-track schedule (%)</span>
            <input
              type="number" min={0} max={100} step={1}
              name="t_onTrack"
              value={thresholds.onTrack}
              onChange={e => setThresholds(t => ({ ...t, onTrack: Number(e.target.value) }))}
              className="mt-2 w-full rounded-sm border border-navy/20 bg-ivory px-3 py-2 text-sm text-navy outline-none focus:border-gold"
            />
            <p className="mt-1 text-[11px] text-navy/50">≥ this ⇒ On track.</p>
          </label>
          <label>
            <span className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>Needs-attention schedule (%)</span>
            <input
              type="number" min={0} max={100} step={1}
              name="t_attention"
              value={thresholds.attention}
              onChange={e => setThresholds(t => ({ ...t, attention: Number(e.target.value) }))}
              className="mt-2 w-full rounded-sm border border-navy/20 bg-ivory px-3 py-2 text-sm text-navy outline-none focus:border-gold"
            />
            <p className="mt-1 text-[11px] text-navy/50">&lt; this ⇒ Behind.</p>
          </label>
          <label>
            <span className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>Freshness window (hours)</span>
            <input
              type="number" min={1} max={168} step={1}
              name="t_freshness"
              value={thresholds.freshness}
              onChange={e => setThresholds(t => ({ ...t, freshness: Number(e.target.value) }))}
              className="mt-2 w-full rounded-sm border border-navy/20 bg-ivory px-3 py-2 text-sm text-navy outline-none focus:border-gold"
            />
            <p className="mt-1 text-[11px] text-navy/50">Older syncs are flagged stale.</p>
          </label>
        </div>
      </fieldset>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={isPending || !sumOk}
          className="rounded-sm bg-gold px-5 py-2 font-label text-xs uppercase text-navy transition hover:brightness-95 disabled:opacity-50"
          style={{ letterSpacing: "0.18em" }}
        >
          {isPending ? "Saving…" : "Save new version"}
        </button>
        {msg && (
          <p role="status" aria-live="polite" className={msg.tone === "ok" ? "text-sm text-status-green" : "text-sm text-maroon"}>
            {msg.text}
          </p>
        )}
      </div>
    </form>
  );
}
