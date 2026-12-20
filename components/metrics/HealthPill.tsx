import type { HealthStatus } from "@/lib/metrics/types";
import clsx from "clsx";

const META: Record<HealthStatus, { label: string; tone: string }> = {
  on_track:          { label: "On track",         tone: "text-status-green border-status-green/40 bg-status-green/5" },
  needs_attention:   { label: "Needs attention",  tone: "text-warning border-antique/40 bg-antique/5" },
  behind_schedule:   { label: "Behind",           tone: "text-maroon border-maroon/40 bg-maroon/5" },
  not_started:       { label: "Not started",      tone: "text-navy/60 border-navy/20" },
  insufficient_data: { label: "Insufficient data", tone: "text-navy/50 border-navy/15" }
};

export function HealthPill({ status, className }: { status: HealthStatus; className?: string }) {
  const m = META[status];
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-sm border px-2 py-1 font-label text-[10px] uppercase",
        m.tone, className
      )}
      style={{ letterSpacing: "0.16em" }}
    >
      {m.label}
    </span>
  );
}

export function ReadinessBar({ value, label }: { value: number | null; label?: string }) {
  if (value === null) {
    return (
      <div>
        {label && <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{label}</p>}
        <p className="mt-2 font-display text-xl text-navy/40">—</p>
      </div>
    );
  }
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div>
      {label && <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{label}</p>}
      <div className="mt-2 flex items-baseline gap-2">
        <span className="font-display text-2xl text-navy">{Math.round(pct)}</span>
        <span className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>/ 100</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-navy/10">
        <div className="h-full bg-gold transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ComponentCard({ title, component }: { title: string; component: { value: number | null; coverage: { numerator: number; denominator: number }; explanation: string } }) {
  const pct = component.value === null ? null : Math.round(component.value * 100);
  return (
    <div className="rounded-md border border-navy/10 bg-pure-white p-4">
      <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{title}</p>
      <p className={clsx("mt-2 font-display text-2xl", pct === null ? "text-navy/40" : "text-navy")}>
        {pct === null ? "—" : `${pct}%`}
      </p>
      <p className="mt-2 text-xs text-navy/60">{component.explanation}</p>
      <p className="mt-1 text-[11px] text-navy/45">Coverage: {component.coverage.numerator}/{component.coverage.denominator}</p>
    </div>
  );
}
