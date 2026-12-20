import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadEvaluationSettings } from "@/lib/metrics/loadFromDb";
import Link from "next/link";

/**
 * Freshness banner — brief §5. Shown when any enabled source's last
 * successful sync is older than the configured freshness threshold
 * (default 24h). Server component; cheap to render inline on every
 * private page that cares.
 */
export async function StaleBanner() {
  const sb = supabaseAdmin();
  const [{ data: sources }, settings] = await Promise.all([
    sb.from("source_connections").select("department_id, enabled, last_success_at"),
    loadEvaluationSettings()
  ]);

  const thresholdMs = settings.thresholds.freshnessHours * 3600 * 1000;
  const now = Date.now();
  const stale: Array<{ id: string; ageHours: number }> = [];
  for (const s of sources ?? []) {
    if (!s.enabled) continue;
    const last = s.last_success_at ? new Date(s.last_success_at).getTime() : null;
    if (last === null || now - last > thresholdMs) {
      stale.push({
        id: s.department_id,
        ageHours: last === null ? Infinity : Math.round((now - last) / 3600 / 1000)
      });
    }
  }

  if (stale.length === 0) return null;

  return (
    <div className="rounded-md border border-antique/40 bg-antique/5 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-label text-[11px] uppercase text-warning" style={{ letterSpacing: "0.18em" }}>
            Stale data
          </p>
          <p className="mt-1 text-sm text-navy/80">
            {stale.length} source{stale.length === 1 ? "" : "s"} haven&apos;t synced within {settings.thresholds.freshnessHours}h:{" "}
            {stale.map(s => `${s.id} (${s.ageHours === Infinity ? "never" : `${s.ageHours}h`})`).join(", ")}.
            Numbers below reflect the last successful sync — current workbook state may have drifted.
          </p>
        </div>
        <Link
          href="/settings/sources"
          className="rounded-sm border border-navy/20 bg-pure-white px-3 py-2 font-label text-[11px] uppercase text-navy transition hover:border-gold"
          style={{ letterSpacing: "0.16em" }}
        >
          Sync now
        </Link>
      </div>
    </div>
  );
}
