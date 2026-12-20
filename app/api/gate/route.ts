import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyGatePassword } from "@/lib/gate/verify";
import { getGateSession } from "@/lib/gate/session";
import { checkRateLimit, recordAttempt, gateLimits } from "@/lib/gate/rateLimit";
import { sanitizeReturnTo, DEFAULT_PRIVATE_DESTINATION } from "@/lib/gate/returnTo";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  password: z.string().min(1).max(512),
  returnTo: z.string().max(2048).optional()
});

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip") ?? "0.0.0.0";
}

function noStoreHeaders(extra: Record<string, string> = {}) {
  return {
    "Cache-Control": "no-store, must-revalidate",
    "Pragma": "no-cache",
    ...extra
  };
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  let parsed: z.infer<typeof bodySchema>;
  try {
    const json = await req.json();
    parsed = bodySchema.parse(json);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_request" }, { status: 400, headers: noStoreHeaders() });
  }

  const limit = await checkRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "rate_limited",
        retryAfterSeconds: limit.retryAfterSeconds
      },
      {
        status: 429,
        headers: noStoreHeaders({ "Retry-After": String(limit.retryAfterSeconds) })
      }
    );
  }

  let valid = false;
  try {
    valid = await verifyGatePassword(parsed.password);
  } catch (err) {
    // Misconfiguration — fail closed with a 503, don't reveal as "wrong password".
    console.error("[gate] verification failed:", (err as Error).message);
    return NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: noStoreHeaders() }
    );
  }

  await recordAttempt(ip, valid);

  if (!valid) {
    return NextResponse.json(
      { ok: false, error: "invalid_password", remainingAttempts: Math.max(0, gateLimits.MAX_ATTEMPTS - (limit.recentFailures + 1)) },
      { status: 401, headers: noStoreHeaders() }
    );
  }

  const session = await getGateSession();
  session.gatePassed = true;
  session.issuedAt = Math.floor(Date.now() / 1000);
  session.sid = randomUUID();
  await session.save();

  const destination = sanitizeReturnTo(parsed.returnTo) || DEFAULT_PRIVATE_DESTINATION;
  return NextResponse.json(
    { ok: true, destination },
    { status: 200, headers: noStoreHeaders() }
  );
}
