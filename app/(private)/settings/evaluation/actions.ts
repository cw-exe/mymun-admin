"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";

const weightsSchema = z.object({
  completion: z.number().min(0).max(100),
  schedule:   z.number().min(0).max(100),
  deadline:   z.number().min(0).max(100),
  milestone:  z.number().min(0).max(100),
  reporting:  z.number().min(0).max(100)
});

const thresholdsSchema = z.object({
  onTrackSchedule: z.number().min(0).max(1),
  needsAttentionSchedule: z.number().min(0).max(1),
  freshnessHours: z.number().int().min(1).max(168)
});

export async function updateEvaluationSettings(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const num = (key: string) => {
    const raw = formData.get(key);
    const n = typeof raw === "string" ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : NaN;
  };

  const weights = {
    completion: num("w_completion"),
    schedule:   num("w_schedule"),
    deadline:   num("w_deadline"),
    milestone:  num("w_milestone"),
    reporting:  num("w_reporting")
  };
  const thresholds = {
    onTrackSchedule: num("t_onTrack") / 100,
    needsAttentionSchedule: num("t_attention") / 100,
    freshnessHours: num("t_freshness")
  };

  const w = weightsSchema.safeParse(weights);
  const t = thresholdsSchema.safeParse(thresholds);
  if (!w.success) return { ok: false, error: "Weights must each be 0–100." };
  if (!t.success) return { ok: false, error: "Thresholds must be within range." };

  const sum = Object.values(w.data).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.01) {
    return { ok: false, error: `Weights must sum to 100 (currently ${sum}).` };
  }
  if (t.data.needsAttentionSchedule >= t.data.onTrackSchedule) {
    return { ok: false, error: "Needs-attention threshold must be strictly less than on-track threshold." };
  }

  const sb = supabaseAdmin();
  const { data: current } = await sb
    .from("evaluation_settings")
    .select("version, weights, thresholds")
    .eq("id", 1)
    .maybeSingle();

  const newVersion = (current?.version ?? 0) + 1;

  // Archive the old row, then update.
  if (current) {
    await sb.from("evaluation_history").insert({
      version: current.version ?? 1,
      weights: current.weights,
      thresholds: current.thresholds,
      changed_by: null
    });
  }

  const { error } = await sb
    .from("evaluation_settings")
    .update({ version: newVersion, weights: w.data, thresholds: t.data, updated_at: new Date().toISOString() })
    .eq("id", 1);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/settings/evaluation");
  revalidatePath("/dashboard");
  revalidatePath("/departments");
  return { ok: true };
}
