interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6 border-b border-navy/10 pb-6">
      <div>
        <p className="font-label text-xs uppercase text-navy/60" style={{ letterSpacing: "0.22em" }}>
          {eyebrow}
        </p>
        <h1 className="mt-2 font-display text-3xl text-navy md:text-4xl" style={{ letterSpacing: "0.02em" }}>
          {title}
        </h1>
        {description && <p className="mt-3 max-w-xl text-sm text-navy/70">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </header>
  );
}

export function EmptyState({
  title,
  body,
  cta
}: {
  title: string;
  body: string;
  cta?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-navy/20 bg-pure-white p-8 text-center">
      <p className="font-display text-base text-navy">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-navy/60">{body}</p>
      {cta && <div className="mt-4 flex justify-center">{cta}</div>}
    </div>
  );
}
