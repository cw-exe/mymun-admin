import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Briefing } from "./generate";

/** Upsert a generated briefing keyed by its week_of. One briefing per week. */
export async function saveBriefing(b: Briefing, ai?: { narrative: string; provider: string; model: string }): Promise<string> {
  const sb = supabaseAdmin();
  const row = {
    week_of: b.weekOf,
    as_of_date: b.asOf,
    source_coverage: b.sourceCoverage,
    conference_schedule_attainment: b.conferenceScheduleAttainment,
    totals: b.totals,
    departments: b.departments,
    evidence: b.evidence,
    caveats: b.caveats,
    ai_narrative: ai?.narrative ?? null,
    ai_provider: ai?.provider ?? null,
    ai_model: ai?.model ?? null,
    generated_at: b.generatedAt
  };
  const { data, error } = await sb
    .from("briefings")
    .upsert(row, { onConflict: "week_of" })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to save briefing");
  return data.id;
}

export async function listBriefings(limit = 20) {
  const sb = supabaseAdmin();
  const { data } = await sb
    .from("briefings")
    .select("id, week_of, as_of_date, generated_at, conference_schedule_attainment, totals, source_coverage, ai_provider")
    .order("week_of", { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getBriefing(id: string) {
  const sb = supabaseAdmin();
  const { data } = await sb.from("briefings").select("*").eq("id", id).maybeSingle();
  return data;
}
