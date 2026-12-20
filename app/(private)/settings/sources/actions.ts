"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DEPARTMENTS, type DepartmentId } from "@/lib/constants/departments";
import { parseDriveInput } from "@/lib/sources/driveUrl";
import { getFileMetadata, XLSX_MIME, NATIVE_SHEETS_MIME, XLSM_MIME } from "@/lib/sources/driveClient";
import { syncSource, syncAllEnabled } from "@/lib/sources/sync";

const DEPT_IDS = DEPARTMENTS.map(d => d.id) as [DepartmentId, ...DepartmentId[]];

const registerSchema = z.object({
  departmentId: z.enum(DEPT_IDS),
  input: z.string().min(1)
});

export async function registerSource(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const parsed = registerSchema.safeParse({
    departmentId: formData.get("departmentId"),
    input: formData.get("input")
  });
  if (!parsed.success) return { ok: false, error: "Invalid form submission." };

  const parsedUrl = parseDriveInput(parsed.data.input);
  if (!parsedUrl.ok) return { ok: false, error: parsedUrl.error };

  const sb = supabaseAdmin();

  // Reject if another department already owns this file ID.
  const { data: existing } = await sb
    .from("source_connections")
    .select("department_id")
    .eq("drive_file_id", parsedUrl.ref.fileId)
    .neq("department_id", parsed.data.departmentId)
    .maybeSingle();
  if (existing) {
    return { ok: false, error: `File ID is already registered to ${existing.department_id}. Each workbook must belong to exactly one department.` };
  }

  // Verify access + MIME before saving.
  let meta;
  try {
    meta = await getFileMetadata(parsedUrl.ref.fileId);
  } catch (e) {
    return { ok: false, error: `Drive access failed: ${(e as Error).message}` };
  }

  // .xlsm is accepted: SheetJS reads raw cell values only (`cellFormula: false`)
  // and never executes VBA server-side. Sync records a data_issue so leadership
  // can see which workbooks ship with macros.
  if (meta.mimeType !== XLSX_MIME && meta.mimeType !== XLSM_MIME && meta.mimeType !== NATIVE_SHEETS_MIME) {
    return { ok: false, error: `Unexpected file type: ${meta.mimeType}` };
  }

  const adapter = meta.mimeType === NATIVE_SHEETS_MIME ? "google_sheets_native" : "google_sheets_xlsx";

  const { error } = await sb
    .from("source_connections")
    .upsert(
      {
        department_id: parsed.data.departmentId,
        drive_file_id: parsedUrl.ref.fileId,
        adapter,
        state: "pending_verification",
        enabled: false
      },
      { onConflict: "department_id" }
    );
  if (error) return { ok: false, error: error.message };

  revalidatePath("/settings/sources");
  return { ok: true };
}

const toggleSchema = z.object({
  departmentId: z.enum(DEPT_IDS),
  enabled: z.enum(["true", "false"])
});

export async function toggleSource(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const parsed = toggleSchema.safeParse({
    departmentId: formData.get("departmentId"),
    enabled: formData.get("enabled")
  });
  if (!parsed.success) return { ok: false, error: "Invalid form submission." };
  const sb = supabaseAdmin();
  const { error } = await sb
    .from("source_connections")
    .update({ enabled: parsed.data.enabled === "true" })
    .eq("department_id", parsed.data.departmentId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings/sources");
  return { ok: true };
}

const syncSchema = z.object({ departmentId: z.enum(DEPT_IDS) });

export async function syncOne(formData: FormData): Promise<{ ok: boolean; error?: string; state?: string; issueCount?: number }> {
  const parsed = syncSchema.safeParse({ departmentId: formData.get("departmentId") });
  if (!parsed.success) return { ok: false, error: "Invalid form submission." };

  const outcome = await syncSource(parsed.data.departmentId, { triggeredBy: "manual" });
  revalidatePath("/settings/sources");
  revalidatePath("/departments");
  revalidatePath(`/departments/${parsed.data.departmentId}`);
  revalidatePath("/dashboard");

  if (outcome.state === "healthy" || outcome.state === "partially_synced") {
    return { ok: true, state: outcome.state, issueCount: outcome.issues.length };
  }
  return { ok: false, error: outcome.errorMessage ?? "Sync failed.", state: outcome.state };
}

export interface SyncAllResult {
  ok: boolean;
  error?: string;
  total?: number;
  healthy?: number;
  partial?: number;
  failed?: number;
  issueCount?: number;
  outcomes?: Array<{
    departmentId: string;
    state: string;
    errorMessage?: string;
    issueCount: number;
  }>;
}

export async function syncAll(): Promise<SyncAllResult> {
  try {
    const { outcomes } = await syncAllEnabled({ triggeredBy: "manual" });
    const healthy = outcomes.filter(o => o.state === "healthy").length;
    const partial = outcomes.filter(o => o.state === "partially_synced").length;
    const failed = outcomes.filter(o => o.state !== "healthy" && o.state !== "partially_synced").length;
    const issueCount = outcomes.reduce((acc, o) => acc + o.issues.length, 0);
    revalidatePath("/settings/sources");
    revalidatePath("/departments");
    revalidatePath("/dashboard");
    revalidatePath("/data-issues");
    return {
      ok: true,
      total: outcomes.length,
      healthy, partial, failed, issueCount,
      outcomes: outcomes.map(o => ({
        departmentId: o.departmentId,
        state: o.state,
        errorMessage: o.errorMessage,
        issueCount: o.issues.length
      }))
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const removeSchema = z.object({ departmentId: z.enum(DEPT_IDS) });

export async function removeSource(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const parsed = removeSchema.safeParse({ departmentId: formData.get("departmentId") });
  if (!parsed.success) return { ok: false, error: "Invalid form submission." };

  const sb = supabaseAdmin();
  // Delete source + its cached current rows. Snapshots are preserved for history.
  await sb.from("task_current").delete().eq("source_department_id", parsed.data.departmentId);
  await sb.from("weekly_report_current").delete().eq("source_department_id", parsed.data.departmentId);
  const { error } = await sb.from("source_connections").delete().eq("department_id", parsed.data.departmentId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings/sources");
  return { ok: true };
}
