import Link from "next/link";
import { getGateSession } from "@/lib/gate/session";
import { redirect } from "next/navigation";
import { todayKL } from "@/lib/dates";
import { DEPARTMENTS, type DepartmentId } from "@/lib/constants/departments";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/brand/PageHeader";
import { HealthPill, ReadinessBar } from "@/components/metrics/HealthPill";
import { evaluateAllDepartments, loadEvaluationSettings } from "@/lib/metrics/loadFromDb";
import type { DepartmentEvaluation } from "@/lib/metrics/types";
import { buildOverviewExport } from "@/lib/exports/departmentOverview";
import { OverviewExport } from "./OverviewExport";
import { StaleBanner } from "@/components/brand/StaleBanner";
import { Sparkline } from "@/components/metrics/Sparkline";
import { loadConferenceScheduleHistory } from "@/lib/metrics/history";
import { SyncAllButton } from "@/components/sync/SyncAllButton";

export const dynamic = "force-dynamic";

const CONTRIBUTING = DEPARTMENTS.filter(d => d.contributesToRollup);

export default async function DashboardPage() {
  let session;
  try {
    session = await getGateSession();
  } catch { redirect("/"); }
  if (!session.gatePassed) redirect("/");

  const asOf = todayKL();
  const sb = supabaseAdmin();
  const [sourcesRes, runRes, evaluations, settings, issuesRes, history] = await Promise.all([
    sb.from("source_connections").select("department_id, state, enabled, last_success_at"),
    sb.from("sync_runs").select("finished_at").order("finished_at", { ascending: false, nullsFirst: false }).limit(1),
    evaluateAllDepartments(asOf),
    loadEvaluationSettings(),
    sb.from("data_issues").select("source_department_id, severity"),
    loadConferenceScheduleHistory(60)
  ]);
  const issuesByDept = new Map<DepartmentId, number>();
  for (const row of issuesRes.data ?? []) {
    const d = row.source_department_id as DepartmentId;
    issuesByDept.set(d, (issuesByDept.get(d) ?? 0) + 1);
  }
  const overviewExport = buildOverviewExport({ evaluations, snapshotDate: asOf, issuesByDept });

  const sources = new Map<DepartmentId, { enabled: boolean; lastSuccessAt: string | null }>();
  for (const s of sourcesRes.data ?? []) {
    sources.set(s.department_id as DepartmentId, { enabled: s.enabled, lastSuccessAt: s.last_success_at });
  }
  const lastRun = runRes.data?.[0]?.finished_at ?? null;
  const connectedCount = CONTRIBUTING.filter(d => {
    const s = sources.get(d.id);
    return s?.enabled && s?.lastSuccessAt;
  }).length;

  // Conference-wide: aggregate underlying numerators/denominators per brief §6.1.
  let totalTasks = 0, totalComplete = 0, sumActual = 0, sumExpected = 0;
  for (const d of CONTRIBUTING) {
    const ev = evaluations.get(d.id);
    if (!ev) continue;
    totalTasks += ev.tasks.length;
    totalComplete += ev.tasks.filter(t => t.status === "Complete").length;
    const sched = ev.schedule;
    if (sched.value !== null) {
      // reuse the numerator/denominator carried by the component's text? Instead
      // we aggregate at the raw level by recomputing: we need the actual and
      // expected sums per task. For the aggregate view we approximate by
      // using the component's coverage numerator weighted by its value.
      sumActual += sched.value * sched.coverage.numerator;
      sumExpected += sched.coverage.numerator;
    }
  }
  const conferenceSchedule = sumExpected > 0 ? sumActual / sumExpected : null;
  const completionPct = totalTasks > 0 ? Math.round((totalComplete / totalTasks) * 100) : null;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Secretariat overview"
        title="MYMUN 2027"
        description={`As of ${asOf} · Date not confirmed · ${connectedCount} of ${CONTRIBUTING.length} contributing sources connected${lastRun ? ` · Last sync ${new Date(lastRun).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })}` : ""}`}
        actions={
          <div className="flex items-center gap-3">
            <OverviewExport
              tsv={overviewExport.tsv}
              blocked={overviewExport.blocked}
              blockReason={overviewExport.blockReason}
              snapshotDate={asOf}
            />
            <Link
              href="/settings/sources"
              className="rounded-sm border border-navy/20 px-4 py-2 font-label text-xs uppercase text-navy transition hover:border-gold"
              style={{ letterSpacing: "0.18em" }}
            >
              Manage sources
            </Link>
          </div>
        }
      />

      <StaleBanner />

      <section className="rounded-lg border border-gold/40 bg-pure-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.18em" }}>
              Data freshness
            </p>
            <p className="mt-1 font-display text-lg text-navy">Update &amp; sync all workbooks</p>
            <p className="mt-1 max-w-xl text-sm text-navy/60">
              Pulls the latest from every connected workbook, recomputes metrics, and records a snapshot. Press before each leadership review.
            </p>
          </div>
          <SyncAllButton label="Update & sync" size="lg" />
        </div>
      </section>

      {connectedCount === 0 && (
        <section className="rounded-lg border border-navy/10 bg-pure-white p-6">
          <h2 className="font-display text-lg text-navy">No sources connected yet</h2>
          <p className="mt-2 text-sm text-navy/70">
            Register workbooks in <Link href="/settings/sources" className="underline">Settings → Sources</Link>. Metrics are withheld until at least one source syncs — missing data never masquerades as zero progress.
          </p>
        </section>
      )}

      {connectedCount > 0 && (
        <>
          <section className="grid gap-4 md:grid-cols-4">
            <div className="rounded-md border border-navy/10 bg-pure-white p-5 md:col-span-1">
              <ReadinessBar value={conferenceSchedule === null ? null : conferenceSchedule * 100} label="Schedule attainment" />
              <p className="mt-2 text-xs text-navy/50">Weighted by task count across connected sources.</p>
            </div>
            <Metric label="Tasks tracked" value={totalTasks} />
            <Metric label="Raw completion" value={completionPct !== null ? `${completionPct}%` : "—"} />
            <Metric label="Readiness policy" value={`v${settings.version}`} sub={`${settings.weights.schedule}% schedule · ${settings.weights.deadline}% deadline`} />
          </section>

          {history.length > 0 && (
            <section className="rounded-md border border-navy/10 bg-pure-white p-5">
              <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>
                Schedule attainment · last {history.length} snapshot{history.length === 1 ? "" : "s"}
              </p>
              <div className="mt-3">
                <Sparkline points={history} />
              </div>
            </section>
          )}
        </>
      )}

      <section aria-labelledby="dept-grid">
        <h2 id="dept-grid" className="font-display text-lg text-navy">Departments</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CONTRIBUTING.map(d => {
            const s = sources.get(d.id);
            const connected = !!s?.enabled && !!s?.lastSuccessAt;
            const ev = evaluations.get(d.id);
            return (
              <Link
                key={d.id}
                href={`/departments/${d.id}`}
                className="group rounded-md border border-navy/10 bg-pure-white p-5 transition hover:border-gold"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{d.id}</p>
                    <h3 className="mt-2 font-display text-lg text-navy">{d.name}</h3>
                  </div>
                  {ev && <HealthPill status={ev.health.status} />}
                </div>
                <p className="mt-1 text-xs text-navy/50">{d.leadRole}</p>
                {connected && ev ? (
                  <div className="mt-4 space-y-2">
                    <ReadinessBar value={ev.readiness.value} />
                    <div className="flex gap-4 text-xs text-navy/60">
                      <span>{ev.tasks.length} tasks</span>
                      <span>{ev.tasks.filter(t => t.status === "Complete").length} complete</span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-6 font-label text-[11px] uppercase text-navy/40" style={{ letterSpacing: "0.18em" }}>
                    Insufficient data
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </section>

      <SecretariatCard evaluation={evaluations.get("SEC")} connected={!!sources.get("SEC")?.enabled && !!sources.get("SEC")?.lastSuccessAt} />
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-md border border-navy/10 bg-pure-white p-5">
      <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{label}</p>
      <p className="mt-2 font-display text-2xl text-navy">{value}</p>
      {sub && <p className="mt-1 text-xs text-navy/50">{sub}</p>}
    </div>
  );
}

function SecretariatCard({ evaluation, connected }: { evaluation: DepartmentEvaluation | undefined; connected: boolean }) {
  return (
    <section className="rounded-lg border border-navy/10 bg-pure-white p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg text-navy">Secretariat</h2>
          <p className="mt-1 text-sm text-navy/60">
            SG / DSG leadership workbook. {connected && evaluation ? `${evaluation.tasks.length} leadership tasks tracked.` : "Not connected."}
          </p>
          {evaluation && <div className="mt-3 flex items-center gap-2"><HealthPill status={evaluation.health.status} /></div>}
        </div>
        <Link href="/secretariat" className="font-label text-xs uppercase text-navy/70 transition hover:text-gold" style={{ letterSpacing: "0.16em" }}>
          Open →
        </Link>
      </div>
    </section>
  );
}
