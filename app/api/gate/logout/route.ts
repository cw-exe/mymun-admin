import { NextResponse } from "next/server";
import { getGateSession } from "@/lib/gate/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getGateSession();
  await session.destroy();
  return NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "no-store, must-revalidate" } }
  );
}
