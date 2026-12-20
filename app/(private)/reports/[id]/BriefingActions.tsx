"use client";

import { useState } from "react";

interface Props {
  briefingId: string;
  weekOf: string;
  csv: string;
}

export function BriefingActions({ briefingId, weekOf, csv }: Props) {
  const [downloaded, setDownloaded] = useState(false);

  const downloadCsv = () => {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mymun-briefing-${weekOf}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  return (
    <div className="flex items-center gap-2" data-print="hide">
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-sm border border-navy/20 bg-pure-white px-3 py-2 font-label text-[11px] uppercase text-navy transition hover:border-gold"
        style={{ letterSpacing: "0.16em" }}
      >
        Print
      </button>
      <button
        type="button"
        onClick={downloadCsv}
        className="rounded-sm border border-navy/20 bg-pure-white px-3 py-2 font-label text-[11px] uppercase text-navy transition hover:border-gold"
        style={{ letterSpacing: "0.16em" }}
      >
        {downloaded ? "Downloaded ✓" : "Download CSV"}
      </button>
      <span className="sr-only">{briefingId}</span>
    </div>
  );
}
