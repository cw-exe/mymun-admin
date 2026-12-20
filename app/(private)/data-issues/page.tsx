import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/brand/PageHeader";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DEPARTMENTS, type DepartmentId } from "@/lib/constants/departments";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ dept?: string; severity?: string; limit?: string }>;
}

export default async function DataIssuesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const deptFilter = (sp.dept ?? "").toUpperCase();
  const severityFilter = sp.severity ?? "";
  const limit = Math.min(500, Math.max(50, parseInt(sp.limit ?? "200", 10) || 200));

  const sb = supabaseAdmin();
  let q = sb
    .from("data_issues")
    .select("id, source_department_id, kind, severity, message, task_id, source_row, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (deptFilter && DEPARTMENTS.some(d => d.id === deptFilter)) {
    q = q.eq("source_department_id", deptFilter);
  }
  if (severityFilter && ["error", "warning", "info"].includes(severityFilter)) {
    q = q.eq("severity", severityFilter);
  }
  const { data } = await q;

  // counts by severity for the header
  const { data: countsRaw } = await sb.from("data_issues").select("severity");
  const counts = { error: 0, warning: 0, info: 0 };
  for (const c of countsRaw ?? []) {
    const s = c.severity as "error" | "warning" | "info";
    if (s === "error" || s === "warning" || s === "info") counts[s] += 1;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Data issues"
        title="What the workbooks are telling us"
        description={`${counts.error} error${counts.error === 1 ? "" : "s"} · ${counts.warning} warning${counts.warning === 1 ? "" : "s"} · ${counts.info} info. Newest first.`}
      />

      <nav aria-label="Filters" className="flex flex-wrap gap-2 rounded-lg border border-navy/10 bg-pure-white p-4">
        <FilterLink label="All departments" href="/data-issues" active={!deptFilter} />
        {DEPARTMENTS.map(d => (
          <FilterLink key={d.id} label={d.id} href={`/data-issues?dept=${d.id}${severityFilter ? `&severity=${severityFilter}` : ""}`} active={deptFilter === d.id} />
        ))}
        <span className="mx-2 h-6 w-px bg-navy/10" aria-hidden />
        <FilterLink label="All severity" href={deptFilter ? `/data-issues?dept=${deptFilter}` : "/data-issues"} active={!severityFilter} />
        {(["error", "warning", "info"] as const).map(s => (
          <FilterLink
            key={s}
            label={s}
            href={`/data-issues?${deptFilter ? `dept=${deptFilter}&` : ""}severity=${s}`}
            active={severityFilter === s}
          />
        ))}
      </nav>

      {(!data || data.length === 0) ? (
        <EmptyState title="No data issues match these filters" body="Try widening the department or severity filter, or run a sync." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-ivory/60">
              <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                <th className="px-4 py-3">Dept</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Kind</th>
                <th className="px-4 py-3">Message</th>
                <th className="px-4 py-3">Row</th>
                <th className="px-4 py-3">Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy/5">
              {data.map(i => (
                <tr key={i.id}>
                  <td className="px-4 py-3">
                    <Link href={`/departments/${i.source_department_id}`} className="font-mono text-xs text-navy/70 underline-offset-2 hover:underline">
                      {i.source_department_id}
                    </Link>
                  </td>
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
      )}
    </div>
  );
}

function FilterLink({ label, href, active }: { label: string; href: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-sm px-3 py-1 font-label text-[11px] uppercase transition ${active ? "bg-navy text-ivory" : "text-navy/70 hover:text-navy"}`}
      style={{ letterSpacing: "0.16em" }}
    >
      {label}
    </Link>
  );
}
