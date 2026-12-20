"use client";

import { useEffect } from "react";

/**
 * Last-resort error boundary — Next.js renders this when the root layout
 * itself throws. Must include its own <html>/<body>. No design tokens
 * imported from globals.css because we can't be sure globals loaded;
 * use inline styles that match the brand palette approximately.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error("[GlobalError]", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#081A34",
          color: "#F5F2EA",
          fontFamily: "Optima, Candara, 'Trebuchet MS', sans-serif"
        }}
      >
        <main style={{ maxWidth: 480, padding: 32, textAlign: "center" }}>
          <p style={{ fontSize: 11, letterSpacing: "0.22em", color: "#EBC16A", textTransform: "uppercase" }}>
            Portal is temporarily unavailable
          </p>
          <h1 style={{ fontSize: 28, marginTop: 16, letterSpacing: "0.02em" }}>
            The Secretariat portal couldn&apos;t start.
          </h1>
          <p style={{ fontSize: 14, marginTop: 16, color: "rgba(245,242,234,0.7)" }}>
            This usually means a server configuration issue. Try again; if it persists, contact the administrator.
          </p>
          {error.digest && (
            <p style={{ marginTop: 12, fontFamily: "ui-monospace,monospace", fontSize: 11, color: "rgba(245,242,234,0.5)" }}>
              ref: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 24,
              padding: "10px 24px",
              background: "#EBC16A",
              color: "#081A34",
              border: "none",
              borderRadius: 2,
              fontSize: 12,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              cursor: "pointer"
            }}
          >
            Retry
          </button>
        </main>
      </body>
    </html>
  );
}
