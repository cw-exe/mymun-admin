"use client";

import { useState } from "react";

interface Props {
  tsv: string;
  blocked: boolean;
  blockReason?: string;
  snapshotDate: string;
}

export function OverviewExport({ tsv, blocked, blockReason, snapshotDate }: Props) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: open a prompt the user can copy from.
      // eslint-disable-next-line no-alert
      window.prompt("Copy the TSV below:", tsv);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={copy}
        disabled={blocked}
        title={blocked ? blockReason ?? "Blocked" : `Copy Department Overview TSV (as of ${snapshotDate})`}
        className="inline-flex items-center gap-2 rounded-sm border border-navy/20 bg-pure-white px-3 py-2 font-label text-[11px] uppercase text-navy transition hover:border-gold disabled:cursor-not-allowed disabled:opacity-40"
        style={{ letterSpacing: "0.16em" }}
      >
        {copied ? "Copied ✓" : "Copy Overview TSV"}
      </button>
      {blocked && (
        <span className="text-xs text-warning">{blockReason}</span>
      )}
    </div>
  );
}
