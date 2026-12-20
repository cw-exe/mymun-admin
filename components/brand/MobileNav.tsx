"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Emblem } from "./Emblem";

interface NavItem { href: string; label: string }

export function MobileNav({ items, signOutSlot }: { items: ReadonlyArray<NavItem>; signOutSlot: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Close drawer when the route changes.
  useEffect(() => { setOpen(false); }, [pathname]);

  // Esc to close.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {/* Mobile top bar — hidden on md+ */}
      <div className="flex items-center justify-between border-b border-navy/10 px-4 py-3 md:hidden" style={{ background: "var(--color-navy)" }}>
        <Link href="/dashboard" className="flex items-center gap-2">
          <Emblem variant="darkbg" size={32} />
          <span className="font-display text-ivory" style={{ letterSpacing: "0.15em" }}>MYMUN</span>
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="mobile-drawer"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(v => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-ivory/20 text-ivory transition hover:border-gold hover:text-gold"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open
              ? (<><line x1="5" y1="5" x2="19" y2="19" /><line x1="19" y1="5" x2="5" y2="19" /></>)
              : (<><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" /></>)}
          </svg>
        </button>
      </div>

      {open && (
        <div
          id="mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Primary navigation"
          className="fixed inset-0 z-40 md:hidden"
        >
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-navy/60 backdrop-blur-sm"
          />
          <nav
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-8 px-6 py-8 shadow-xl"
            style={{ background: "var(--color-navy)" }}
          >
            <Link href="/dashboard" className="flex items-center gap-3 outline-none">
              <Emblem variant="darkbg" size={44} />
              <div className="font-display text-ivory" style={{ letterSpacing: "0.15em" }}>MYMUN</div>
            </Link>
            <ul className="space-y-1">
              {items.map(item => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="block rounded-sm px-3 py-2 font-label text-xs uppercase text-ivory/80 transition hover:bg-ivory/5 hover:text-gold focus:bg-ivory/5 focus:text-gold"
                    style={{ letterSpacing: "0.16em" }}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-auto">{signOutSlot}</div>
          </nav>
        </div>
      )}
    </>
  );
}
