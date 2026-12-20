import Link from "next/link";
import { PageHeader } from "@/components/brand/PageHeader";
import { DEPARTMENTS, type DepartmentId } from "@/lib/constants/departments";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { todayKL } from "@/lib/dates";

export const dynamic = "force-dynamic";

async function loadSummary() {
  const sb = supabaseAdmin();
  const [sourcesRes, tasksRes] = await Promise.all([
    sb.from("source_connections").select("department_id, state, enabled, last_success_at"),
    sb.from("task_current").select("source_department_id, status")
  ]);
  const sources = new Map<DepartmentId, { state: string; enabled: boolean; last: string | null }>();
  for (const s of sourcesRes.data ?? []) {
    sources.set(s.department_id as DepartmentId, {
      state: s.state, enabled: s.enabled, last: s.last_success_at
    });
  }
  const counts = new Map<DepartmentId, { total: number; complete: number }>();
  for (const t of tasksRes.data ?? []) {
    const d = t.source_department_id as DepartmentId;
    const c = counts.get(d) ?? { total: 0, complete: 0 };
    c.total += 1;
    if (t.status === "Complete") c.complete += 1;
    counts.set(d, c);
  }
  return { sources, counts };
}

export default async function DepartmentsPage() {
  const asOf = todayKL();
  const { sources, counts } = await loadSummary();
  const rows = DEPARTMENTS.filter(d => d.contributesToRollup);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Departments"
        title="Delivery across the eight portfolios"
        description={`As of ${asOf}. Each department is evaluated against its own task source — parent portfolios are derived views and do not double-count their children.`}
      />

      <div className="overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-ivory/60">
            <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
              <th className="px-5 py-3">Dept</th>
              <th className="px-5 py-3">Lead</th>
              <th className="px-5 py-3">Source</th>
              <th className="px-5 py-3 text-right">Tasks</th>
              <th className="px-5 py-3 text-right">Complete</th>
              <th className="px-5 py-3">Last sync</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy/5">
            {rows.map(d => {
              const src = sources.get(d.id);
              const cnt = counts.get(d.id);
              const connected = !!src?.enabled && !!src?.last;
              return (
                <tr key={d.id}>
                  <td className="px-5 py-4">
                    <div className="font-display text-sm text-navy">{d.id}</div>
                    <div className="text-xs text-navy/60">{d.name}</div>
                  </td>
                  <td className="px-5 py-4 text-xs text-navy/70">{d.leadRole}</td>
                  <td className="px-5 py-4">
                    {src ? (
                      <StatePill state={src.state} />
                    ) : (
                      <StatePill state="not_connected" />
                    )}
                  </td>
                  <td className="px-5 py-4 text-right text-sm text-navy/80">{connected ? cnt?.total ?? 0 : "—"}</td>
                  <td className="px-5 py-4 text-right text-sm text-navy/80">{connected ? cnt?.complete ?? 0 : "—"}</td>
                  <td className="px-5 py-4 text-xs text-navy/60">{src?.last ? new Date(src.last).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" }) : "Never"}</td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={`/departments/${d.id}`}
                      className="font-label text-[11px] uppercase text-navy/70 transition hover:text-gold"
                      style={{ letterSpacing: "0.16em" }}
                    >
                      Open →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatePill({ state }: { state: string }) {
  const labels: Record<string, { label: string; tone: string }> = {
    not_connected:        { label: "Not connected",   tone: "text-navy/50 border-navy/15" },
    pending_verification: { label: "Pending",         tone: "text-navy/70 border-navy/20" },
    syncing:              { label: "Syncing",         tone: "text-navy border-gold" },
    healthy:              { label: "Healthy",         tone: "text-status-green border-status-green/40" },
    partially_synced:     { label: "Partial",         tone: "text-warning border-antique/40" },
    stale:                { label: "Stale",           tone: "text-warning border-antique/40" },
    access_denied:        { label: "Access denied",   tone: "text-maroon border-maroon/40" },
    schema_mismatch:      { label: "Schema drift",    tone: "text-maroon border-maroon/40" },
    error:                { label: "Error",           tone: "text-maroon border-maroon/40" }
  };
  const l = labels[state] ?? labels.not_connected!;
  return (
    <span
      className={`inline-flex items-center rounded-sm border px-2 py-1 font-label text-[10px] uppercase ${l.tone}`}
      style={{ letterSpacing: "0.16em" }}
    >
      {l.label}
    </span>
  );
}
