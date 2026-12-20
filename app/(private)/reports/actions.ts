"use server";

import { revalidatePath } from "next/cache";
import { todayKL } from "@/lib/dates";
import { evaluateAllDepartments } from "@/lib/metrics/loadFromDb";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DEPARTMENTS } from "@/lib/constants/departments";
import { generateBriefing } from "@/lib/briefings/generate";
import { saveBriefing } from "@/lib/briefings/persist";
import { generateAINarrative } from "@/lib/ai/adapter";

const CONTRIBUTING = DEPARTMENTS.filter(d => d.contributesToRollup);

export async function generateWeeklyBriefing(): Promise<{ ok: boolean; id?: string; error?: string; aiUsed?: boolean }> {
  try {
    const asOf = todayKL();
    const sb = supabaseAdmin();
    const [sources, evaluations] = await Promise.all([
      sb.from("source_connections").select("department_id, enabled, last_success_at"),
      evaluateAllDepartments(asOf)
    ]);
    const connectedCount = CONTRIBUTING.filter(d => {
      const s = (sources.data ?? []).find(r => r.department_id === d.id);
      return s?.enabled && s?.last_success_at;
    }).length;

    const briefing = generateBriefing({ evaluations, connectedCount, asOf });
    const ai = await generateAINarrative(briefing);
    const id = await saveBriefing(briefing, ai ?? undefined);

    revalidatePath("/reports");
    return { ok: true, id, aiUsed: !!ai };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
