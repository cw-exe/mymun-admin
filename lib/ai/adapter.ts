import type { Briefing } from "@/lib/briefings/generate";

/**
 * Provider-agnostic AI adapter — brief §8.
 *
 * We send the deterministic briefing structure as JSON (numbers, department
 * IDs, task IDs, issue types). We do NOT send raw Sheet cell text or
 * participant data. The model's job is purely to synthesise an executive
 * summary and a plain-language narrative that cites the task IDs already
 * present in the deterministic structure.
 *
 * Output schema is enforced client-side; if the model returns anything
 * unexpected, we discard it and fall back to no narrative.
 *
 * Supported providers (opt-in via env):
 *   AI_PROVIDER=anthropic + ANTHROPIC_API_KEY  (uses Claude)
 *   AI_PROVIDER=openai    + OPENAI_API_KEY     (uses GPT)
 *   AI_PROVIDER unset or "none" → disabled, generator returns null
 */

export interface AINarrative {
  narrative: string;
  provider: string;
  model: string;
}

const SYSTEM_PROMPT = `You are an executive-briefing assistant for the MYMUN Secretariat.
You receive a deterministic JSON structure describing the current state of the Malaysia Youth MUN Conference preparation (department readiness, overdue tasks, missing reports, next-7-day deadlines).

Your ONLY job is to write a plain-language executive summary (3–5 sentences) followed by one or two paragraphs that highlight the most important signals a Secretary-General needs to act on this week. You must:
- Only state facts that are present in the JSON.
- Refer to departments by their 2–4 letter ID (ACD, FIN, etc.), never invent names.
- Cite task IDs from the evidence array when claiming something is overdue or blocked.
- Keep tone diplomatic, confident and brief. No emoji, no motivational prose, no advice beyond what the data supports.
- Do not score, rank, or classify — those are in the data already.
- If the data is sparse, acknowledge it. Never fabricate.

Return ONLY a JSON object: { "narrative": "...markdown string..." }`;

export async function generateAINarrative(briefing: Briefing): Promise<AINarrative | null> {
  const provider = (process.env.AI_PROVIDER ?? "").toLowerCase();
  if (!provider || provider === "none") return null;

  // Compact payload to avoid blowing the context window.
  const payload = {
    weekOf: briefing.weekOf,
    asOf: briefing.asOf,
    sourceCoverage: briefing.sourceCoverage,
    conferenceScheduleAttainment: briefing.conferenceScheduleAttainment,
    totals: briefing.totals,
    departments: briefing.departments.map(d => ({
      id: d.id, status: d.status, readiness: d.readiness,
      taskCount: d.taskCount, openOverdue: d.openOverdue, openBlocked: d.openBlocked,
      reasons: d.reasons
    })),
    actions: briefing.actions,
    evidence: briefing.evidence.slice(0, 30),
    upcomingWeek: briefing.upcomingWeek.slice(0, 25),
    caveats: briefing.caveats
  };

  try {
    if (provider === "anthropic") return await callAnthropic(payload);
    if (provider === "openai") return await callOpenAI(payload);
  } catch (err) {
    console.error("[ai] narrative generation failed:", (err as Error).message);
    return null;
  }
  return null;
}

async function callAnthropic(payload: unknown): Promise<AINarrative | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model,
      max_tokens: 1200,
      system: SYSTEM_PROMPT,
      messages: [
        { role: "user", content: `Here is the deterministic briefing JSON. Write the narrative per the instructions.\n\n${JSON.stringify(payload)}` }
      ]
    })
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
  const data = await res.json() as { content?: Array<{ type: string; text?: string }> };
  const text = data.content?.find(c => c.type === "text")?.text ?? "";
  const narrative = extractNarrative(text);
  if (!narrative) return null;
  return { narrative, provider: "anthropic", model };
}

async function callOpenAI(payload: unknown): Promise<AINarrative | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "authorization": `Bearer ${key}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Here is the deterministic briefing JSON. Write the narrative per the instructions.\n\n${JSON.stringify(payload)}` }
      ]
    })
  });
  if (!res.ok) throw new Error(`OpenAI API ${res.status}`);
  const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content ?? "";
  const narrative = extractNarrative(text);
  if (!narrative) return null;
  return { narrative, provider: "openai", model };
}

/** Extract the narrative string from a JSON response; tolerate stray text. */
function extractNarrative(text: string): string | null {
  const trimmed = text.trim();
  // Try parsing directly, then look for the first { ... } block.
  for (const candidate of [trimmed, trimmed.match(/\{[\s\S]*\}/)?.[0] ?? ""]) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed.narrative === "string" && parsed.narrative.trim().length > 0) {
        return parsed.narrative.trim();
      }
    } catch { /* fall through */ }
  }
  return null;
}
