import { PageHeader } from "@/components/brand/PageHeader";
import { DEPARTMENTS, type DepartmentId } from "@/lib/constants/departments";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { serviceAccountEmail } from "@/lib/sources/driveClient";
import Link from "next/link";
import { SourceRow } from "./SourceRow";
import { SyncAllButton } from "@/components/sync/SyncAllButton";

export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const sb = supabaseAdmin();
  const { data: rows } = await sb
    .from("source_connections")
    .select("department_id, drive_file_id, state, enabled, last_attempt_at, last_success_at, last_error");

  const byDept = new Map<DepartmentId, {
    driveFileId: string; state: string; enabled: boolean;
    lastAttemptAt: string | null; lastSuccessAt: string | null; lastError: string | null;
  }>();
  for (const r of rows ?? []) {
    byDept.set(r.department_id as DepartmentId, {
      driveFileId: r.drive_file_id,
      state: r.state,
      enabled: r.enabled,
      lastAttemptAt: r.last_attempt_at,
      lastSuccessAt: r.last_success_at,
      lastError: r.last_error
    });
  }

  const saEmail = serviceAccountEmail();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Settings · Sources"
        title="Workbook connections"
        description="Register one Drive workbook per department. The MYMUN service account must be shared on each workbook as Viewer before sync will succeed."
        actions={<SyncAllButton />}
      />

      {saEmail ? (
        <div className="rounded-lg border border-navy/10 bg-pure-white p-5">
          <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>Share each workbook with</p>
          <p className="mt-2 font-mono text-sm text-navy">{saEmail}</p>
          <p className="mt-2 text-xs text-navy/60">Read-only (Viewer) access. The portal never writes back to Drive.</p>
        </div>
      ) : (
        <div className="rounded-lg border border-maroon/30 bg-pure-white p-5">
          <p className="font-label text-[11px] uppercase text-maroon" style={{ letterSpacing: "0.18em" }}>Service account not configured</p>
          <p className="mt-2 text-sm text-navy/70">Set <code className="font-mono">GOOGLE_SERVICE_ACCOUNT_KEY_B64</code> in your environment and restart the dev server. See README → GCP setup.</p>
        </div>
      )}

      <div className="flex justify-end">
        <Link
          href="/settings/sources/sync-log"
          className="font-label text-[11px] uppercase text-navy/60 transition hover:text-navy"
          style={{ letterSpacing: "0.16em" }}
        >
          View sync history →
        </Link>
      </div>

      <div className="space-y-3">
        {DEPARTMENTS.map(d => (
          <SourceRow
            key={d.id}
            departmentId={d.id}
            departmentName={d.name}
            leadRole={d.leadRole}
            current={byDept.get(d.id) ?? null}
          />
        ))}
      </div>
    </div>
  );
}
