"use client";

import { useState, useTransition } from "react";
import clsx from "clsx";
import { syncAll, type SyncAllResult } from "@/app/(private)/settings/sources/actions";

const STATE_TONE: Record<string, string> = {
  healthy:          "text-status-green",
  partially_synced: "text-warning",
  pending_verification: "text-navy/60",
  access_denied:    "text-maroon",
  schema_mismatch:  "text-maroon",
  error:            "text-maroon",
  not_registered:   "text-navy/60",
  disabled:         "text-navy/60"
};

const STATE_LABEL: Record<string, string> = {
  healthy:              "Healthy",
  partially_synced:     "Partial",
  pending_verification: "Pending",
  access_denied:        "Access denied",
  schema_mismatch:      "Schema drift",
  error:                "Error",
  not_registered:       "Not registered",
  disabled:             "Disabled"
};

export function SyncAllButton({
  label = "Sync everything",
  size = "md"
}: { label?: string; size?: "md" | "lg" } = {}) {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<SyncAllResult | null>(null);
  const [expanded, setExpanded] = useState(false);

  const run = () => {
    setResult(null);
    startTransition(async () => {
      const res = await syncAll();
      setResult(res);
      setExpanded(true);
    });
  };

  const summary = (() => {
    if (!result) return null;
    if (!result.ok) return { tone: "err" as const, text: result.error ?? "Sync failed." };
    const { total = 0, healthy = 0, partial = 0, failed = 0, issueCount = 0 } = result;
    const tone = failed > 0 ? "err" : partial > 0 || issueCount > 0 ? "warn" : "ok";
    return {
      tone,
      text: `Synced ${total} source${total === 1 ? "" : "s"}: ${healthy} healthy, ${partial} partial, ${failed} failed · ${issueCount} data issue${issueCount === 1 ? "" : "s"}.`
    };
  })();

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={run}
          disabled={isPending}
          aria-busy={isPending}
          className={clsx(
            "inline-flex items-center gap-2 rounded-sm bg-gold font-label uppercase text-navy transition hover:brightness-95 disabled:cursor-wait disabled:opacity-70",
            size === "lg" ? "px-6 py-3 text-sm" : "px-4 py-2 text-xs"
          )}
          style={{ letterSpacing: "0.18em" }}
        >
          {isPending && (
            <span aria-hidden="true" className={clsx("inline-block animate-spin rounded-full border-2 border-navy/30 border-t-navy", size === "lg" ? "h-4 w-4" : "h-3 w-3")} />
          )}
          {isPending ? "Syncing…" : label}
        </button>
        {summary && (
          <span
            role="status"
            aria-live="polite"
            className={
              summary.tone === "err"  ? "text-xs text-maroon"
            : summary.tone === "warn" ? "text-xs text-warning"
            :                           "text-xs text-status-green"
            }
          >
            {summary.text}
          </span>
        )}
      </div>

      {result?.ok && result.outcomes && result.outcomes.length > 0 && (
        <details
          open={expanded}
          onToggle={e => setExpanded((e.target as HTMLDetailsElement).open)}
          className="w-full max-w-md rounded-md border border-navy/10 bg-pure-white"
        >
          <summary className="cursor-pointer px-4 py-2 font-label text-[11px] uppercase text-navy/70 hover:text-navy" style={{ letterSpacing: "0.16em" }}>
            Per-source outcomes ({result.outcomes.length})
          </summary>
          <ul className="divide-y divide-navy/5">
            {result.outcomes.map(o => (
              <li key={o.departmentId} className="flex flex-col gap-1 px-4 py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-xs text-navy/80">{o.departmentId}</span>
                  <span className={`font-label text-[10px] uppercase ${STATE_TONE[o.state] ?? "text-navy/60"}`} style={{ letterSpacing: "0.16em" }}>
                    {STATE_LABEL[o.state] ?? o.state}
                  </span>
                </div>
                {o.errorMessage && (
                  <p className="text-[11px] text-maroon">{o.errorMessage}</p>
                )}
                {o.issueCount > 0 && (
                  <p className="text-[11px] text-warning">{o.issueCount} data issue{o.issueCount === 1 ? "" : "s"} logged.</p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
