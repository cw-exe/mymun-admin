"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * Error boundary for all private routes — Next.js renders this when a
 * server component throws. The boundary is scoped: the outer layout
 * (sidebar, nav) keeps rendering, only the main content area shows the
 * friendly recovery UI.
 */
export default function PrivateError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error("[PrivateError]", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl space-y-6 py-12 text-center">
      <p className="font-label text-[11px] uppercase text-maroon" style={{ letterSpacing: "0.22em" }}>Something went wrong</p>
      <h1 className="font-display text-3xl text-navy">We hit an unexpected error on this page.</h1>
      <p className="text-sm text-navy/70">
        The rest of the portal is unaffected. You can retry, go back to the dashboard, or contact the administrator if this keeps happening.
      </p>
      {error.digest && <p className="font-mono text-[11px] text-navy/50">ref: {error.digest}</p>}
      <div className="flex justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-sm bg-gold px-5 py-2 font-label text-xs uppercase text-navy transition hover:brightness-95"
          style={{ letterSpacing: "0.18em" }}
        >
          Retry
        </button>
        <Link
          href="/dashboard"
          className="rounded-sm border border-navy/20 px-5 py-2 font-label text-xs uppercase text-navy transition hover:border-gold"
          style={{ letterSpacing: "0.18em" }}
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
