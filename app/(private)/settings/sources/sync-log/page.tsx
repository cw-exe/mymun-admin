import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/brand/PageHeader";
import { Breadcrumbs } from "@/components/brand/Breadcrumbs";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const STATE_TONE: Record<string, string> = {
  healthy:              "text-status-green",
  partially_synced:     "text-warning",
  pending_verification: "text-navy/60",
  access_denied:        "text-maroon",
  schema_mismatch:      "text-maroon",
  error:                "text-maroon"
};

export default async function SyncLogPage() {
  const sb = supabaseAdmin();
  const { data: runs } = await sb
    .from("sync_runs")
    .select("id, triggered_by, started_at, finished_at, summary")
    .order("started_at", { ascending: false })
    .limit(20);

  const runIds = (runs ?? []).map(r => r.id);
  const { data: results } = runIds.length > 0
    ? await sb.from("sync_source_results")
        .select("run_id, department_id, state, error_code, error_message, rows_valid, rows_quarantined, started_at, finished_at")
        .in("run_id", runIds)
        .order("started_at", { ascending: true })
    : { data: [] };

  const resultsByRun = new Map<string, typeof results>();
  for (const r of results ?? []) {
    const list = resultsByRun.get(r.run_id) ?? [];
    list.push(r);
    resultsByRun.set(r.run_id, list);
  }

  return (
    <div className="space-y-8">
      <Breadcrumbs crumbs={[
        { href: "/settings/sources", label: "Sources" },
        { label: "Sync log" }
      ]} />
      <PageHeader
        eyebrow="Settings · Sources · Log"
        title="Sync run history"
        description="The last 20 sync runs — manual or scheduled — with per-source outcomes."
      />

      {(!runs || runs.length === 0) ? (
        <EmptyState title="No sync runs yet" body="Trigger a sync from Settings → Sources, or wait for the scheduled run." />
      ) : (
        <div className="space-y-4">
          {runs.map(run => {
            const perSource = resultsByRun.get(run.id) ?? [];
            const healthy = perSource.filter(r => r.state === "healthy").length;
            const failed = perSource.filter(r => r.state !== "healthy" && r.state !== "partially_synced").length;
            return (
              <details key={run.id} className="rounded-lg border border-navy/10 bg-pure-white open:shadow-sm">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                      {run.triggered_by}
                    </p>
                    <p className="mt-1 font-mono text-xs text-navy/70">
                      {new Date(run.started_at).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-navy/70">
                    <span>{perSource.length} source{perSource.length === 1 ? "" : "s"}</span>
                    <span className="text-status-green">{healthy} healthy</span>
                    {failed > 0 && <span className="text-maroon">{failed} failed</span>}
                  </div>
                </summary>
                <div className="border-t border-navy/10">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-ivory/60">
                      <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                        <th className="px-4 py-2">Dept</th>
                        <th className="px-4 py-2">State</th>
                        <th className="px-4 py-2">Rows</th>
                        <th className="px-4 py-2">Duration</th>
                        <th className="px-4 py-2">Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-navy/5">
                      {perSource.map(r => {
                        const ms = r.finished_at && r.started_at
                          ? new Date(r.finished_at).getTime() - new Date(r.started_at).getTime()
                          : null;
                        return (
                          <tr key={r.run_id + r.department_id}>
                            <td className="px-4 py-2">
                              <Link href={`/departments/${r.department_id}`} className="font-mono text-xs text-navy/70 underline-offset-2 hover:underline">
                                {r.department_id}
                              </Link>
                            </td>
                            <td className="px-4 py-2">
                              <span className={`font-label text-[10px] uppercase ${STATE_TONE[r.state] ?? "text-navy/60"}`} style={{ letterSpacing: "0.16em" }}>
                                {r.state}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-xs text-navy/70">
                              {r.rows_valid ?? "—"}
                              {(r.rows_quarantined ?? 0) > 0 && <span className="ml-2 text-warning">({r.rows_quarantined} quarantined)</span>}
                            </td>
                            <td className="px-4 py-2 text-xs text-navy/70">{ms !== null ? `${(ms / 1000).toFixed(1)}s` : "—"}</td>
                            <td className="px-4 py-2 text-xs text-maroon">{r.error_message ?? ""}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
