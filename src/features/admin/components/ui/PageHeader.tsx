import type { ReactNode } from "react";

// A screen's title, the line under it and its main actions.
export default function PageHeader({ title, subtitle, actions, before }: { title: string; subtitle?: ReactNode; actions?: ReactNode; before?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        {before}
        <h1 className="text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-[1.875rem]">{title}</h1>
        {subtitle && <p className="text-sm text-muted sm:text-[0.9375rem]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}
