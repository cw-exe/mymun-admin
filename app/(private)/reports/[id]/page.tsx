import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/brand/PageHeader";
import { HealthPill } from "@/components/metrics/HealthPill";
import { getBriefing } from "@/lib/briefings/persist";
import type { Briefing } from "@/lib/briefings/generate";
import type { DepartmentId } from "@/lib/constants/departments";
import { briefingToCsv } from "@/lib/briefings/csv";
import { BriefingActions } from "./BriefingActions";
import { Breadcrumbs } from "@/components/brand/Breadcrumbs";

export const dynamic = "force-dynamic";

interface Props { params: Promise<{ id: string }>; }

export default async function BriefingPage({ params }: Props) {
  const { id } = await params;
  const row = await getBriefing(id);
  if (!row) notFound();

  const departments = row.departments as Briefing["departments"];
  const totals = row.totals as Briefing["totals"];
  const evidence = row.evidence as Briefing["evidence"];
  const caveats = row.caveats as string[];
  const coverage = row.source_coverage as { connected: number; expected: number };
  const narrative = row.ai_narrative as string | null;
  const schedule = row.conference_schedule_attainment as number | null;

  return (
    <div className="space-y-8">
      <div data-print="hide">
        <Breadcrumbs crumbs={[
          { href: "/reports", label: "Reports" },
          { label: `Week of ${row.week_of}` }
        ]} />
      </div>
      <PageHeader
        eyebrow={`Briefing · week of ${row.week_of}`}
        title="Executive briefing"
        description={`Generated ${new Date(row.generated_at).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })} · ${coverage.connected} of ${coverage.expected} contributing sources covered${row.ai_provider ? ` · narrative by ${row.ai_provider}` : ""}`}
        actions={
          <div className="flex items-center gap-3">
            <Link href="/reports" data-print="hide" className="font-label text-xs uppercase text-navy/70 hover:text-navy" style={{ letterSpacing: "0.16em" }}>← All briefings</Link>
            <BriefingActions
              briefingId={String(row.id)}
              weekOf={String(row.week_of)}
              csv={briefingToCsv({
                weekOf: row.week_of, weekEnd: row.week_of, asOf: row.as_of_date,
                generatedAt: row.generated_at,
                sourceCoverage: coverage,
                conferenceScheduleAttainment: schedule,
                totals,
                departments,
                upcomingWeek: (row as unknown as { upcomingWeek?: Briefing["upcomingWeek"] }).upcomingWeek ?? [],
                actions: (row as unknown as { actions?: Briefing["actions"] }).actions ?? [],
                evidence,
                caveats
              })}
            />
          </div>
        }
      />

      <section className="grid gap-4 md:grid-cols-4">
        <Card label="Schedule attainment" value={schedule == null ? "—" : `${Math.round(schedule * 100)}%`} />
        <Card label="Tasks tracked" value={totals.tasks} />
        <Card label="Complete" value={totals.complete} />
        <Card label="Overdue (open)" value={totals.openOverdue} tone={totals.openOverdue > 0 ? "warning" : undefined} />
      </section>

      {narrative && (
        <section className="rounded-lg border border-navy/10 bg-pure-white p-6">
          <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>Narrative — {row.ai_provider}</p>
          <div className="prose prose-sm mt-3 max-w-none whitespace-pre-wrap text-navy/80">{narrative}</div>
          <p className="mt-4 text-[11px] text-navy/50">AI-generated prose. Numbers and classifications below are deterministic — the model cannot change them.</p>
        </section>
      )}

      <section>
        <h2 className="font-display text-lg text-navy">Departments</h2>
        <div className="mt-4 space-y-3">
          {departments.map(d => (
            <div key={d.id} className="rounded-md border border-navy/10 bg-pure-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{d.id}</p>
                  <h3 className="font-display text-base text-navy">{d.name}</h3>
                </div>
                <HealthPill status={d.status} />
              </div>
              {d.reasons.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs text-navy/60">
                  {d.reasons.map((r, i) => <li key={i}>• {r}</li>)}
                </ul>
              )}
              <p className="mt-2 text-xs text-navy/60">
                {d.taskCount} tasks · {d.openOverdue} overdue · {d.openBlocked} blocked
                {d.readiness !== null && ` · readiness ${Math.round(d.readiness)}/100`}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-display text-lg text-navy">Recommended actions</h2>
        <ol className="mt-4 space-y-2">
          {(row.evidence as Briefing["evidence"]).length === 0 && (row as unknown as { departments?: unknown }).departments ? null : null}
          <ActionsList briefing={row as unknown as Briefing} />
        </ol>
      </section>

      <section>
        <h2 className="font-display text-lg text-navy">Evidence</h2>
        <p className="mt-1 text-xs text-navy/60">Each row traces back to a task in the source workbook.</p>
        <div className="mt-4 overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-ivory/60">
              <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                <th className="px-4 py-3">Dept</th>
                <th className="px-4 py-3">Task ID</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy/5">
              {evidence.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-navy/50">No overdue or blocked tasks.</td></tr>
              ) : evidence.map((e, i) => (
                <tr key={`${e.departmentId}-${e.taskId}-${i}`}>
                  <td className="px-4 py-3">
                    <Link href={`/departments/${e.departmentId}`} className="font-mono text-xs text-navy/70 underline-offset-2 hover:underline">
                      {e.departmentId}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-navy">{e.taskId}</td>
                  <td className="px-4 py-3 text-xs text-navy/70">{e.due ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-navy/70">{e.status ?? "—"}</td>
                  <td className="px-4 py-3 text-xs">
                    {e.overdue && <span className="mr-2 font-label text-[10px] uppercase text-maroon" style={{ letterSpacing: "0.16em" }}>Overdue</span>}
                    {e.blocked && <span className="font-label text-[10px] uppercase text-warning" style={{ letterSpacing: "0.16em" }}>Blocked</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {caveats.length > 0 && (
        <section className="rounded-lg border border-antique/30 bg-pure-white p-5">
          <h2 className="font-label text-[11px] uppercase text-warning" style={{ letterSpacing: "0.18em" }}>Data-quality caveats</h2>
          <ul className="mt-2 space-y-1 text-sm text-navy/70">
            {caveats.map((c, i) => <li key={i}>• {c}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function Card({ label, value, tone }: { label: string; value: number | string; tone?: "warning" }) {
  return (
    <div className="rounded-md border border-navy/10 bg-pure-white p-4">
      <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{label}</p>
      <p className={`mt-2 font-display text-2xl ${tone === "warning" ? "text-maroon" : "text-navy"}`}>{value}</p>
    </div>
  );
}

// Inline actions list — pulls from the stored briefing structure.
import type { BriefingAction } from "@/lib/briefings/generate";
function ActionsList({ briefing }: { briefing: Briefing }) {
  // Actions aren't stored separately; we approximate from department reasons + evidence.
  // For stored briefings we reconstruct from the departments payload.
  const actions = (briefing as unknown as { actions?: BriefingAction[] }).actions ?? [];
  if (actions.length === 0) {
    return <li className="rounded-md border border-dashed border-navy/20 bg-pure-white p-4 text-sm text-navy/60">No actions required.</li>;
  }
  const colour: Record<BriefingAction["urgency"], string> = {
    critical: "text-maroon",
    high: "text-warning",
    medium: "text-navy",
    low: "text-navy/60"
  };
  return (
    <>
      {actions.map((a, i) => (
        <li key={i} className="rounded-md border border-navy/10 bg-pure-white p-4">
          <p className={`font-label text-[11px] uppercase ${colour[a.urgency]}`} style={{ letterSpacing: "0.18em" }}>{a.urgency}</p>
          <p className="mt-1 text-sm text-navy">{a.text}</p>
          {a.evidenceTaskIds.length > 0 && (
            <p className="mt-1 font-mono text-[11px] text-navy/60">{a.evidenceTaskIds.join(", ")}</p>
          )}
        </li>
      ))}
    </>
  );
}

type _Dept = DepartmentId;
