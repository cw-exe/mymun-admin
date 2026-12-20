"use client";

import { useState, useRef, FormEvent } from "react";
import { useRouter } from "next/navigation";

interface GateFormProps {
  returnTo: string;
}

type Status =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "error"; message: string }
  | { kind: "rateLimited"; retryAfterSeconds: number };

export function GateForm({ returnTo }: GateFormProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (status.kind === "submitting") return;
    setStatus({ kind: "submitting" });
    try {
      const res = await fetch("/api/gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, returnTo })
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) {
        const destination = typeof body.destination === "string" && body.destination.startsWith("/")
          ? body.destination
          : "/dashboard";
        router.replace(destination);
        router.refresh();
        return;
      }
      if (res.status === 429) {
        setStatus({ kind: "rateLimited", retryAfterSeconds: body.retryAfterSeconds ?? 60 });
      } else if (res.status === 503) {
        setStatus({ kind: "error", message: "The portal is temporarily unavailable. Please contact the administrator." });
      } else {
        setStatus({ kind: "error", message: "Incorrect password. Please try again." });
      }
      setPassword("");
      requestAnimationFrame(() => inputRef.current?.focus());
    } catch {
      setStatus({ kind: "error", message: "Network error. Please try again." });
    }
  };

  const isSubmitting = status.kind === "submitting";
  const errorMessage =
    status.kind === "error" ? status.message
    : status.kind === "rateLimited" ? `Too many attempts. Please wait ${status.retryAfterSeconds} seconds before trying again.`
    : null;

  return (
    <form onSubmit={onSubmit} noValidate aria-describedby={errorMessage ? "gate-error" : undefined}>
      <label htmlFor="gate-password" className="block text-xs uppercase font-label text-ivory/70" style={{ letterSpacing: "0.18em" }}>
        Password
      </label>
      <div className="mt-2 relative">
        <input
          ref={inputRef}
          id="gate-password"
          name="password"
          type={showPassword ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          autoFocus
          required
          spellCheck={false}
          disabled={isSubmitting || status.kind === "rateLimited"}
          aria-invalid={status.kind === "error"}
          aria-required="true"
          className="w-full rounded-sm border border-ivory/20 bg-ivory px-4 py-3 pr-14 text-navy placeholder-navy/40 outline-none transition focus:border-gold"
          style={{ fontSize: "16px" }} /* 16px prevents iOS zoom-in */
          placeholder=""
        />
        <button
          type="button"
          onClick={() => setShowPassword(s => !s)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          aria-pressed={showPassword}
          tabIndex={0}
          className="absolute inset-y-0 right-0 flex items-center px-3 font-label text-xs uppercase text-navy/60 transition hover:text-navy focus:text-navy"
          style={{ letterSpacing: "0.12em" }}
        >
          {showPassword ? "Hide" : "Show"}
        </button>
      </div>

      {errorMessage && (
        <p
          id="gate-error"
          role="alert"
          aria-live="polite"
          className="mt-3 text-sm text-maroon"
          style={{ color: "var(--color-maroon)" }}
        >
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting || status.kind === "rateLimited" || password.length === 0}
        className="mt-6 inline-flex w-full items-center justify-center rounded-sm bg-gold px-5 py-3 font-label text-sm font-medium text-navy transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
        style={{ letterSpacing: "0.18em", background: "var(--color-gold)" }}
      >
        {isSubmitting ? "Verifying…" : "Continue"}
      </button>
    </form>
  );
}
