import { notFound } from "next/navigation";
import { PageHeader, EmptyState } from "@/components/brand/PageHeader";
import { DEPARTMENTS, type DepartmentId } from "@/lib/constants/departments";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { todayKL, isOverdue } from "@/lib/dates";
import { evaluateOneDepartment } from "@/lib/metrics/loadFromDb";
import { HealthPill, ReadinessBar, ComponentCard } from "@/components/metrics/HealthPill";
import { Gantt } from "@/components/metrics/Gantt";
import { Breadcrumbs } from "@/components/brand/Breadcrumbs";
import { PLANNING_START_DEFAULT, PLANNING_END_DEFAULT } from "@/lib/constants/timezone";
import { TaskTable } from "./TaskTable";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function DepartmentDetail({ params }: Props) {
  const { id } = await params;
  const upper = id.toUpperCase() as DepartmentId;
  const dept = DEPARTMENTS.find(d => d.id === upper);
  if (!dept) notFound();

  const sb = supabaseAdmin();
  const [src, evaluation, issuesRes] = await Promise.all([
    sb.from("source_connections").select("state, enabled, last_success_at, last_error, drive_file_id").eq("department_id", upper).maybeSingle(),
    evaluateOneDepartment(upper, todayKL()),
    sb.from("data_issues")
      .select("id, kind, severity, message, task_id, source_row, created_at")
      .eq("source_department_id", upper)
      .order("created_at", { ascending: false })
      .limit(50)
  ]);

  const asOf = todayKL();
  const connected = !!src.data?.enabled && !!src.data?.last_success_at;

  return (
    <div className="space-y-10">
      <Breadcrumbs crumbs={[
        { href: "/departments", label: "Departments" },
        { label: dept.id }
      ]} />
      <PageHeader
        eyebrow={dept.id}
        title={dept.name}
        description={`${dept.leadRole} · as of ${asOf}`}
        actions={evaluation && <HealthPill status={evaluation.health.status} />}
      />

      {!connected && (
        <EmptyState
          title="No live data for this department yet"
          body="Register the department's workbook in Settings → Sources, verify access, then run a sync."
        />
      )}

      {connected && evaluation && (
        <>
          <section className="grid gap-4 md:grid-cols-[1fr_2fr]">
            <div className="rounded-md border border-navy/10 bg-pure-white p-5">
              <ReadinessBar value={evaluation.readiness.value} label="Readiness" />
              <p className="mt-3 text-xs text-navy/60">{evaluation.readiness.explanation}</p>
              {evaluation.health.reasons.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-navy/60">
                  {evaluation.health.reasons.map((r, i) => <li key={i}>• {r}</li>)}
                </ul>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <ComponentCard title="Completion" component={evaluation.completion} />
              <ComponentCard title="Schedule" component={evaluation.schedule} />
              <ComponentCard title="Deadline" component={evaluation.deadline} />
              <ComponentCard title="Milestones" component={evaluation.milestone} />
              <ComponentCard title="Reporting" component={evaluation.reporting} />
            </div>
          </section>

          <section>
            <h2 className="font-display text-lg text-navy">Timeline</h2>
            <p className="mt-1 text-xs text-navy/60">
              Each row is a task; each column a planning week. Bars reflect status; the current week is highlighted.
            </p>
            <div className="mt-4">
              <Gantt
                tasks={evaluation.tasks}
                windowStart={PLANNING_START_DEFAULT}
                windowEnd={PLANNING_END_DEFAULT}
                asOf={asOf}
              />
            </div>
          </section>

          <section>
            <TaskTable
              tasks={evaluation.tasks.map(t => ({
                taskId: t.taskId,
                title: t.title,
                owner: t.owner,
                dueDate: t.dueDate,
                rawProgress: t.rawProgress,
                status: t.status
              }))}
              asOf={asOf}
            />
          </section>

          <section>
            <h2 className="font-display text-lg text-navy">Weekly reports</h2>
            <div className="mt-4 overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-ivory/60">
                  <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                    <th className="px-4 py-3">Week</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3">By</th>
                    <th className="px-4 py-3">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy/5">
                  {evaluation.reports.slice(0, 25).map(r => (
                    <tr key={r.weekOfMonday}>
                      <td className="px-4 py-3 text-xs text-navy/70">{r.weekOfMonday}</td>
                      <td className="px-4 py-3 text-xs text-navy/70">{r.dueSunday}</td>
                      <td className="px-4 py-3 text-xs text-navy/70">{r.submittedOn ?? "—"}</td>
                      <td className="px-4 py-3 text-xs text-navy/70">{r.preparedBy || "—"}</td>
                      <td className={`px-4 py-3 text-xs ${r.state === "Missing" ? "text-maroon" : r.state === "Submitted late" ? "text-warning" : "text-navy/70"}`}>{r.state}</td>
                    </tr>
                  ))}
                  {evaluation.reports.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-navy/50">No weekly reports yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="font-display text-lg text-navy">Data issues</h2>
            <p className="mt-1 text-xs text-navy/60">Latest 50 across all syncs for this source.</p>
            <IssuesList issues={issuesRes.data ?? []} />
          </section>
        </>
      )}
    </div>
  );
}

interface IssueRow {
  id: number;
  kind: string;
  severity: string;
  message: string;
  task_id: string | null;
  source_row: number | null;
  created_at: string;
}

function IssuesList({ issues }: { issues: IssueRow[] }) {
  if (issues.length === 0) {
    return <div className="mt-4 rounded-md border border-dashed border-navy/20 bg-pure-white p-6 text-center text-sm text-navy/60">No data issues recorded.</div>;
  }
  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-ivory/60">
          <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
            <th className="px-4 py-3">Severity</th>
            <th className="px-4 py-3">Kind</th>
            <th className="px-4 py-3">Message</th>
            <th className="px-4 py-3">Row</th>
            <th className="px-4 py-3">Seen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-navy/5">
          {issues.map(i => (
            <tr key={i.id}>
              <td className="px-4 py-3">
                <span className={`font-label text-[10px] uppercase ${i.severity === "error" ? "text-maroon" : i.severity === "warning" ? "text-warning" : "text-navy/50"}`} style={{ letterSpacing: "0.16em" }}>
                  {i.severity}
                </span>
              </td>
              <td className="px-4 py-3 font-mono text-[11px] text-navy/60">{i.kind}</td>
              <td className="px-4 py-3 text-xs text-navy">{i.message}</td>
              <td className="px-4 py-3 text-xs text-navy/60">{i.task_id ?? (i.source_row != null ? `row ${i.source_row}` : "—")}</td>
              <td className="px-4 py-3 text-[11px] text-navy/50">{new Date(i.created_at).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
