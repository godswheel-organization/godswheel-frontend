import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

// A white panel on the grey page.
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("overflow-hidden rounded-[20px] border border-border bg-surface", className)} {...props} />;
}

// A card's title row, ruled off from what follows.
export function CardHeader({ title, titleId, aside, subtitle }: { title: string; titleId?: string; aside?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6 sm:py-5">
      <div className="min-w-0">
        <h2 id={titleId} className="text-[1.0625rem] font-semibold text-foreground sm:text-lg">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {aside}
    </div>
  );
}
