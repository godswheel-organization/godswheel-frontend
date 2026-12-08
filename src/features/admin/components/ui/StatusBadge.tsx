import { cn } from "@/lib/utils/cn";

export type BadgeTone = "success" | "warning" | "neutral" | "danger" | "brand";

const TONES: Record<BadgeTone, string> = {
  success: "bg-success-50 text-success-700",
  warning: "bg-warning-50 text-warning-700",
  neutral: "bg-gray-100 text-gray-700",
  danger: "bg-error-50 text-error-700",
  brand: "bg-brand-50 text-brand-700",
};

const DOTS: Record<BadgeTone, string> = {
  success: "bg-success-500",
  warning: "bg-warning-500",
  neutral: "bg-gray-500",
  danger: "bg-error-500",
  brand: "bg-brand-500",
};

// A small pill with a dot: Published, Scheduled, Draft, Verified…
export default function StatusBadge({ tone, children, className }: { tone: BadgeTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap sm:text-[0.8125rem]", TONES[tone], className)}>
      <span className={cn("size-1.5 rounded-full", DOTS[tone])} aria-hidden />
      {children}
    </span>
  );
}
