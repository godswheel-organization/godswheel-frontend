import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export interface Pill<T extends string> {
  value: T;
  label: string;
  count?: number;
  // Drawn in red when it has a count: "Missing info 45".
  alert?: boolean;
}

const pillClass = (active: boolean, alert: boolean) =>
  cn(
    "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition",
    active
      ? "border-brand-500 bg-brand-500 text-white"
      : alert
        ? "border-error-300 bg-white text-error-600 hover:bg-error-50"
        : "border-gray-300 bg-white text-foreground hover:bg-gray-50"
  );

// Status tabs as links (the choice lives in the URL, so it survives reloads and can be shared).
export function PillLinks<T extends string>({ label, pills, active, href }: { label: string; pills: Pill<T>[]; active: T; href: (value: T) => string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {pills.map((pill) => (
        <Link
          key={pill.value}
          href={href(pill.value)}
          scroll={false}
          aria-current={pill.value === active ? "page" : undefined}
          className={pillClass(pill.value === active, Boolean(pill.alert && pill.count))}
        >
          {pill.label}
          {pill.count !== undefined && <span className="tabular-nums">{pill.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

// The same pills as buttons, for a choice kept on the screen only.
export function PillButtons<T extends string>({ label, pills, active, onChange }: { label: string; pills: Pill<T>[]; active: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {pills.map((pill) => (
        <button
          key={pill.value}
          type="button"
          aria-pressed={pill.value === active}
          onClick={() => onChange(pill.value)}
          className={pillClass(pill.value === active, Boolean(pill.alert && pill.count))}
        >
          {pill.label}
          {pill.count !== undefined && <span className="tabular-nums">{pill.count}</span>}
        </button>
      ))}
    </div>
  );
}
