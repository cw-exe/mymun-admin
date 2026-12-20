import { NextRequest, NextResponse } from "next/server";
import { required } from "@/lib/env";
import { syncAllEnabled } from "@/lib/sources/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Vercel enforces a ~10s hobby-plan limit on cron routes; on Pro it's 300s.
// Sync can take ~1s per source + Drive API time. 60s is a safe cap we try to
// hold ourselves to by syncing serially inside syncAllEnabled.
export const maxDuration = 60;

/**
 * Hourly scheduled sync. Called by Vercel Cron or any external caller that
 * presents the shared secret as a Bearer token.
 *
 *   curl -H "Authorization: Bearer $MYMUN_SCHEDULED_SYNC_SECRET" \
 *        https://admin.malaysiayouthmun.com/api/sync/scheduled
 *
 * Fails closed: if the secret env var is not configured, the endpoint
 * refuses to run so a misconfiguration can't accidentally expose a
 * no-auth sync trigger.
 *
 * Vercel's cron hits `GET /api/sync/scheduled` with an Authorization
 * header set to `Bearer <value>` where value is `CRON_SECRET` from the
 * Vercel project env. Configure the project so that `CRON_SECRET` has
 * the same value as `MYMUN_SCHEDULED_SYNC_SECRET`.
 */
export async function GET(req: NextRequest) {
  let expected: string;
  try {
    expected = required("MYMUN_SCHEDULED_SYNC_SECRET");
  } catch {
    return NextResponse.json({ ok: false, error: "scheduled_sync_not_configured" }, { status: 503 });
  }

  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  // Constant-time comparison to avoid timing leaks on a shared secret.
  if (!safeEqual(token, expected)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  try {
    const { runId, outcomes } = await syncAllEnabled({ triggeredBy: "scheduled" });
    const healthy = outcomes.filter(o => o.state === "healthy").length;
    const partial = outcomes.filter(o => o.state === "partially_synced").length;
    const failed = outcomes.filter(o => o.state !== "healthy" && o.state !== "partially_synced").length;
    const issueCount = outcomes.reduce((acc, o) => acc + o.issues.length, 0);
    return NextResponse.json({
      ok: true, runId,
      total: outcomes.length, healthy, partial, failed, issueCount,
      outcomes: outcomes.map(o => ({
        departmentId: o.departmentId, state: o.state,
        errorCode: o.errorCode ?? null,
        issueCount: o.issues.length
      }))
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
