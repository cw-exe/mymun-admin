import Link from "next/link";
import { Suspense } from "react";
import { Emblem } from "@/components/brand/Emblem";
import { NavProgress } from "@/components/brand/NavProgress";
import { MobileNav } from "@/components/brand/MobileNav";
import { SignOut } from "./SignOut";

const navItems = [
  { href: "/dashboard",          label: "Overview" },
  { href: "/departments",        label: "Departments" },
  { href: "/secretariat",        label: "Secretariat" },
  { href: "/reports",            label: "Reports" },
  { href: "/data-issues",        label: "Data issues" },
  { href: "/settings/sources",   label: "Settings" }
] as const;

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh" style={{ background: "var(--color-ivory)" }}>
      <Suspense fallback={null}><NavProgress /></Suspense>
      <MobileNav items={navItems} signOutSlot={<SignOut />} />
      <div className="grid min-h-dvh grid-cols-1 md:grid-cols-[232px_1fr]">
        <aside className="hidden md:flex flex-col gap-10 border-r border-navy/10 px-6 py-8" style={{ background: "var(--color-navy)" }}>
          <Link href="/dashboard" className="flex items-center gap-3 outline-none">
            <Emblem variant="darkbg" size={44} />
            <div className="font-display text-ivory" style={{ letterSpacing: "0.15em" }}>
              MYMUN
            </div>
          </Link>
          <nav aria-label="Primary">
            <ul className="space-y-1">
              {navItems.map(item => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="block rounded-sm px-3 py-2 font-label text-xs uppercase text-ivory/70 transition hover:bg-ivory/5 hover:text-gold focus:bg-ivory/5 focus:text-gold"
                    style={{ letterSpacing: "0.16em" }}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-auto">
            <SignOut />
          </div>
        </aside>

        <main className="px-6 py-10 md:px-10 md:py-12 max-w-[1400px] w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
