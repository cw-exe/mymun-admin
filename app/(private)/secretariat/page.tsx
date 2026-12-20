import { PageHeader, EmptyState } from "@/components/brand/PageHeader";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { todayKL, isOverdue } from "@/lib/dates";
import { evaluateOneDepartment } from "@/lib/metrics/loadFromDb";
import { HealthPill, ReadinessBar, ComponentCard } from "@/components/metrics/HealthPill";
import { Gantt } from "@/components/metrics/Gantt";
import { PLANNING_START_DEFAULT, PLANNING_END_DEFAULT } from "@/lib/constants/timezone";

export const dynamic = "force-dynamic";

export default async function SecretariatPage() {
  const sb = supabaseAdmin();
  const asOf = todayKL();
  const [src, evaluation, decisionsRes, risksRes, approvalsRes, meetingsRes] = await Promise.all([
    sb.from("source_connections").select("state, enabled, last_success_at").eq("department_id", "SEC").maybeSingle(),
    evaluateOneDepartment("SEC", asOf),
    sb.from("decision_register").select("*").order("decision_date", { ascending: false, nullsFirst: false }).limit(50),
    sb.from("risk_register").select("*").order("review_due", { ascending: true, nullsFirst: false }).limit(50),
    sb.from("approval_tracker").select("*").order("target_date", { ascending: true, nullsFirst: false }).limit(50),
    sb.from("meeting_actions").select("*").order("due_date", { ascending: true, nullsFirst: false }).limit(50)
  ]);

  const connected = !!src.data?.enabled && !!src.data?.last_success_at;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Secretariat"
        title="SG & DSG leadership"
        description={`SG/DSG tasks, master Gantt, decisions, risks, approvals and meeting action items. Separate from the eight departmental portfolios. As of ${asOf}.`}
        actions={evaluation && <HealthPill status={evaluation.health.status} />}
      />

      {!connected && (
        <EmptyState
          title="Secretariat workbook not connected"
          body="Register the SG & DSG workbook in Settings → Sources. Until then, leadership metrics will be marked Insufficient data."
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
            <h2 className="font-display text-lg text-navy">Master timeline</h2>
            <p className="mt-1 text-xs text-navy/60">SG/DSG own tasks, planned across the conference window.</p>
            <div className="mt-4">
              <Gantt tasks={evaluation.tasks} windowStart={PLANNING_START_DEFAULT} windowEnd={PLANNING_END_DEFAULT} asOf={asOf} />
            </div>
          </section>

          <section>
            <h2 className="font-display text-lg text-navy">Open leadership tasks</h2>
            <div className="mt-4 overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-ivory/60">
                  <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy/5">
                  {evaluation.tasks.filter(t => t.status !== "Complete").slice(0, 30).map(t => (
                    <tr key={t.taskId}>
                      <td className="px-4 py-3 font-mono text-xs text-navy/70">{t.taskId}</td>
                      <td className="px-4 py-3 text-sm text-navy">{t.title}</td>
                      <td className="px-4 py-3 text-xs text-navy/70">{t.owner || "—"}</td>
                      <td className="px-4 py-3 text-xs">
                        {t.dueDate ?? "—"}
                        {t.dueDate && isOverdue(t.dueDate, asOf) && (
                          <span className="ml-2 font-label text-[10px] uppercase text-maroon" style={{ letterSpacing: "0.16em" }}>Overdue</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-navy/70">{t.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <RegisterSection title="Decisions" subtitle="Key leadership decisions and outcomes."
            columns={["ID", "Date", "Decision", "Owner", "Status", "Next review"]}
            rows={(decisionsRes.data ?? []).map(r => [
              r.decision_id, r.decision_date ?? "—", r.decision ?? "—", r.owner ?? "—", r.status ?? "—", r.next_review ?? "—"
            ])}
          />

          <RegisterSection title="Risks" subtitle="Open risk register with mitigations."
            columns={["ID", "Risk", "Likelihood", "Impact", "Mitigation", "Review due", "Status"]}
            rows={(risksRes.data ?? []).map(r => [
              r.risk_id, r.risk ?? "—", r.likelihood ?? "—", r.impact ?? "—", r.mitigation ?? "—",
              r.review_due ?? "—", r.status ?? "—"
            ])}
          />

          <RegisterSection title="Approvals" subtitle="Pending and granted institutional approvals."
            columns={["ID", "Document", "Party", "Target", "Submitted", "Approved", "Status"]}
            rows={(approvalsRes.data ?? []).map(r => [
              r.approval_id, r.document ?? "—", r.approving_party ?? "—",
              r.target_date ?? "—", r.submitted_on ?? "—", r.approved_on ?? "—", r.status ?? "—"
            ])}
          />

          <RegisterSection title="Meeting action items" subtitle="Actions and owners from recent meetings."
            columns={["ID", "Meeting", "Action", "Owner", "Due", "Status"]}
            rows={(meetingsRes.data ?? []).map(r => [
              r.action_id, r.meeting_date ?? "—", r.action ?? "—",
              r.owner ?? "—", r.due_date ?? "—", r.status ?? "—"
            ])}
          />
        </>
      )}
    </div>
  );
}

function RegisterSection({
  title, subtitle, columns, rows
}: { title: string; subtitle: string; columns: string[]; rows: (string | number)[][] }) {
  return (
    <section>
      <h2 className="font-display text-lg text-navy">{title}</h2>
      <p className="mt-1 text-xs text-navy/60">{subtitle}</p>
      <div className="mt-4 overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-ivory/60">
            <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
              {columns.map(c => <th key={c} className="px-4 py-3">{c}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-navy/5">
            {rows.length === 0 ? (
              <tr><td colSpan={columns.length} className="px-4 py-8 text-center text-xs text-navy/50">No entries.</td></tr>
            ) : rows.map((cells, i) => (
              <tr key={i}>
                {cells.map((c, j) => (
                  <td key={j} className={j === 0 ? "px-4 py-3 font-mono text-[11px] text-navy/60" : "px-4 py-3 text-xs text-navy/80"}>
                    {String(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
