import clsx from "clsx";

export function Wordmark({ className, size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  // Guide p.05: Optima with 0.15em tracking for display, free of effects.
  const sizes = {
    sm: "text-3xl",
    md: "text-5xl",
    lg: "text-6xl md:text-7xl"
  } as const;
  return (
    <div className={clsx("flex flex-col items-center font-display text-ivory", className)}>
      <span
        className={clsx(sizes[size], "font-normal")}
        style={{ letterSpacing: "0.15em" }}
      >
        MYMUN
      </span>
      <span
        className="mt-3 text-xs uppercase font-label text-ivory/70"
        style={{ letterSpacing: "0.22em" }}
      >
        Malaysia Youth MUN Conference
      </span>
    </div>
  );
}
