import { PageHeader } from "@/components/brand/PageHeader";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadEvaluationSettings } from "@/lib/metrics/loadFromDb";
import { EvaluationForm } from "./EvaluationForm";

export const dynamic = "force-dynamic";

export default async function EvaluationSettings() {
  const settings = await loadEvaluationSettings();
  const sb = supabaseAdmin();
  const { data: history } = await sb
    .from("evaluation_history")
    .select("version, weights, thresholds, changed_at")
    .order("changed_at", { ascending: false })
    .limit(20);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Settings · Evaluation"
        title="Readiness score weights and thresholds"
        description="Weights control the relative contribution of each component to the overall readiness score. Thresholds define the health bands. Changes are versioned and audited."
      />

      <EvaluationForm initial={settings} />

      <section>
        <h2 className="font-display text-lg text-navy">Version history</h2>
        <p className="mt-1 text-xs text-navy/60">Last 20 changes. Current version in effect: v{settings.version}.</p>
        <div className="mt-4 overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-ivory/60">
              <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3">Weights</th>
                <th className="px-4 py-3">Thresholds</th>
                <th className="px-4 py-3">Changed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy/5">
              {(history ?? []).length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-xs text-navy/50">No prior versions.</td></tr>
              ) : (history ?? []).map(h => (
                <tr key={h.version}>
                  <td className="px-4 py-3 font-mono text-xs text-navy/70">v{h.version}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-navy/70">{JSON.stringify(h.weights)}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-navy/70">{JSON.stringify(h.thresholds)}</td>
                  <td className="px-4 py-3 text-[11px] text-navy/50">{new Date(h.changed_at).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
