import Link from "next/link";

const nav = [
  { href: "/settings/sources", label: "Sources" },
  { href: "/settings/evaluation", label: "Evaluation" }
] as const;

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <nav aria-label="Settings sub-navigation">
        <ul className="flex gap-6 border-b border-navy/10 pb-2">
          {nav.map(item => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="font-label text-xs uppercase text-navy/60 transition hover:text-navy"
                style={{ letterSpacing: "0.16em" }}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}
