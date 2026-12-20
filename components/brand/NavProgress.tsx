"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Top-of-page navigation progress bar. Shows a thin gold sliver while a route
 * transition is in flight and auto-dismisses once the new page's RSC payload
 * has arrived. Lightweight — no third-party router event library.
 *
 * Trigger: intercept clicks on same-origin anchor tags that will change the
 * pathname. Settle: whenever the pathname/searchParams observable changes,
 * fade the bar out.
 */
export function NavProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      if (e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.("a") as HTMLAnchorElement | null;
      if (!anchor || !anchor.href) return;
      if (anchor.target && anchor.target !== "" && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      let url: URL;
      try { url = new URL(anchor.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      setVisible(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    // Let the new page paint one frame, then hide the bar.
    timeoutRef.current = setTimeout(() => setVisible(false), 180);
    return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  if (!visible) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-navy/5"
    >
      <div
        className="h-full w-full bg-gold"
        style={{ animation: "nav-progress 1s cubic-bezier(0.4, 0, 0.2, 1) infinite" }}
      />
    </div>
  );
}
