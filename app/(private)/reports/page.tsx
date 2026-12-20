import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/brand/PageHeader";
import { listBriefings } from "@/lib/briefings/persist";
import { todayKL } from "@/lib/dates";
import { GenerateButton } from "./GenerateButton";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const briefings = await listBriefings(30);
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Reports"
        title="Weekly executive briefings"
        description={`Deterministic snapshots with source coverage, prioritised actions and an evidence table of linked task IDs. As of ${todayKL()}.`}
        actions={<GenerateButton />}
      />

      {briefings.length === 0 ? (
        <EmptyState
          title="No briefings generated yet"
          body="Click 'Generate this week's briefing'. The report is computed from the deterministic metrics engine. Narrative prose, if enabled, is added on top; it cannot change the numbers."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-ivory/60">
              <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                <th className="px-4 py-3">Week of</th>
                <th className="px-4 py-3">Generated</th>
                <th className="px-4 py-3">Coverage</th>
                <th className="px-4 py-3 text-right">Schedule</th>
                <th className="px-4 py-3 text-right">Tasks</th>
                <th className="px-4 py-3">Narrative</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy/5">
              {briefings.map(b => {
                const cov = b.source_coverage as { connected: number; expected: number };
                const totals = b.totals as { tasks?: number };
                const sched = b.conference_schedule_attainment as number | null;
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-mono text-xs text-navy/70">{b.week_of}</td>
                    <td className="px-4 py-3 text-xs text-navy/60">{new Date(b.generated_at).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })}</td>
                    <td className="px-4 py-3 text-xs text-navy/70">{cov?.connected ?? 0}/{cov?.expected ?? 8}</td>
                    <td className="px-4 py-3 text-right text-xs text-navy/70">{sched == null ? "—" : `${Math.round(sched * 100)}%`}</td>
                    <td className="px-4 py-3 text-right text-xs text-navy/70">{totals?.tasks ?? 0}</td>
                    <td className="px-4 py-3 text-xs text-navy/60">{b.ai_provider ? `via ${b.ai_provider}` : "deterministic"}</td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/reports/${b.id}`} className="font-label text-[11px] uppercase text-navy/70 transition hover:text-gold" style={{ letterSpacing: "0.16em" }}>
                        Open →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
