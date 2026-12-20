import { getIronSession, type IronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { required } from "@/lib/env";

export interface GateSession {
  /** Set to `true` once the shared password has been accepted. */
  gatePassed?: boolean;
  /** Seconds since epoch when the session was issued (for audit). */
  issuedAt?: number;
  /** Deterministic session id used to revoke a single session server-side. */
  sid?: string;
}

const COOKIE_NAME = "mymun_gate";
const TTL_SECONDS = 12 * 60 * 60; // 12 hours

export function gateSessionOptions(): SessionOptions {
  return {
    password: required("MYMUN_GATE_SESSION_SECRET"),
    cookieName: COOKIE_NAME,
    ttl: TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      // host-only: no `domain` field
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: TTL_SECONDS
    }
  };
}

export async function getGateSession(): Promise<IronSession<GateSession>> {
  const store = await cookies();
  return getIronSession<GateSession>(store, gateSessionOptions());
}

export const GATE_COOKIE_NAME = COOKIE_NAME;
