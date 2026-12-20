"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { generateWeeklyBriefing } from "./actions";

export function GenerateButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  const run = () => {
    setMsg(null);
    startTransition(async () => {
      const res = await generateWeeklyBriefing();
      if (!res.ok) {
        setMsg(res.error ?? "Failed to generate.");
        return;
      }
      if (res.id) {
        router.push(`/reports/${res.id}`);
      }
    });
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={run}
        disabled={isPending}
        aria-busy={isPending}
        className="inline-flex items-center gap-2 rounded-sm bg-gold px-4 py-2 font-label text-xs uppercase text-navy transition hover:brightness-95 disabled:cursor-wait disabled:opacity-70"
        style={{ letterSpacing: "0.18em" }}
      >
        {isPending && (
          <span aria-hidden="true" className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-navy/30 border-t-navy" />
        )}
        {isPending ? "Generating…" : "Generate this week's briefing"}
      </button>
      {msg && <p role="status" aria-live="polite" className="text-xs text-maroon">{msg}</p>}
    </div>
  );
}
