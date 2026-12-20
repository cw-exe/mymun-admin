import type { HistoryPoint } from "@/lib/metrics/history";

/**
 * Minimal SVG sparkline. Chosen over a chart library because the only
 * visualisation the brief actually needs right now is "schedule attainment
 * over available history" — a single line with a trend indicator. Zero
 * client JS, zero deps.
 */
export function Sparkline({
  points,
  width = 320,
  height = 56
}: { points: HistoryPoint[]; width?: number; height?: number }) {
  const scorable = points.filter(p => p.attainment !== null) as Array<HistoryPoint & { attainment: number }>;
  if (scorable.length < 2) {
    return (
      <div className="flex h-14 items-center text-xs text-navy/50">
        Not enough history to chart yet — need at least two days with eligible tasks.
      </div>
    );
  }

  const PADDING = 4;
  const xs = (i: number) => PADDING + (i / (scorable.length - 1)) * (width - 2 * PADDING);
  const ys = (v: number) => height - PADDING - v * (height - 2 * PADDING);

  const pathD = scorable.map((p, i) => `${i === 0 ? "M" : "L"} ${xs(i).toFixed(2)} ${ys(p.attainment).toFixed(2)}`).join(" ");
  const lastX = xs(scorable.length - 1);
  const lastY = ys(scorable[scorable.length - 1]!.attainment);
  const firstV = scorable[0]!.attainment;
  const lastV = scorable[scorable.length - 1]!.attainment;
  const delta = lastV - firstV;

  // Area fill for visual weight.
  const area = `${pathD} L ${lastX.toFixed(2)} ${(height - PADDING).toFixed(2)} L ${PADDING} ${(height - PADDING).toFixed(2)} Z`;

  const trendColour = delta > 0.02 ? "var(--color-status-green)" : delta < -0.02 ? "var(--color-maroon)" : "var(--color-navy)";

  return (
    <div className="flex items-center gap-4">
      <svg width={width} height={height} role="img" aria-label={`Conference schedule attainment across ${scorable.length} snapshots`}>
        <path d={area} fill="var(--color-gold)" fillOpacity="0.15" />
        <path d={pathD} fill="none" stroke="var(--color-gold)" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx={lastX} cy={lastY} r="3" fill={trendColour} />
      </svg>
      <div>
        <p className="font-display text-2xl text-navy">{Math.round(lastV * 100)}%</p>
        <p className={`font-label text-[10px] uppercase ${delta > 0.02 ? "text-status-green" : delta < -0.02 ? "text-maroon" : "text-navy/60"}`} style={{ letterSpacing: "0.18em" }}>
          {delta > 0 ? "▲" : delta < 0 ? "▼" : "→"} {Math.abs(Math.round(delta * 100))} pt vs {scorable[0]!.date}
        </p>
      </div>
    </div>
  );
}
