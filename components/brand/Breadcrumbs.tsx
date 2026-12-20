import Link from "next/link";

export interface Crumb {
  href?: string;
  label: string;
}

/**
 * Minimal, screen-reader-friendly breadcrumb trail. The final crumb is the
 * current page and renders as plain text; everything before it is a link.
 */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs">
      <ol className="flex flex-wrap items-center gap-1 font-label text-navy/60" style={{ letterSpacing: "0.12em" }}>
        <li>
          <Link href="/dashboard" className="uppercase transition hover:text-navy">Dashboard</Link>
        </li>
        {crumbs.map((c, i) => (
          <li key={i} className="flex items-center gap-1">
            <span aria-hidden="true" className="text-navy/40">/</span>
            {c.href && i < crumbs.length - 1 ? (
              <Link href={c.href} className="uppercase transition hover:text-navy">{c.label}</Link>
            ) : (
              <span aria-current="page" className="uppercase text-navy/80">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
