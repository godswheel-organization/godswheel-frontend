import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { toApiError } from "@/lib/api/apiError";
import { cn } from "@/lib/utils/cn";
import { Skeleton } from "@/shared/ui/skeleton/Skeleton";
import { smallButton } from "./styles";

// What an admin call's failure means, in a sentence.
export function adminErrorMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  const { status, code, message } = toApiError(error);
  if (code === "network_error") return "Couldn't reach the server. Check the connection and try again.";
  if (status === 401) return "Your admin session has ended. Sign in again.";
  if (status === 404) return "That isn't there any more. It may have been deleted.";
  return message ?? fallback;
}

export function ErrorPanel({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-wrap items-center gap-3 rounded-2xl border border-error-200 bg-error-25 px-5 py-4 text-sm text-error-700", className)}>
      <CircleAlert className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">{adminErrorMessage(error, "Couldn't load this. Try again.")}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className={smallButton}>
          Try again
        </button>
      )}
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-error-200 bg-error-25 px-4 py-3 text-sm text-error-700">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>{children}</p>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 px-6 py-12 text-center">
      <p className="font-semibold text-foreground">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

// Grey bars in the shape of rows, while a list loads.
export function RowSkeletons({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden className="flex flex-col">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-border px-6 py-4 last:border-b-0">
          <Skeleton className="size-11 rounded-[10px] bg-gray-100" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2 bg-gray-100" />
            <Skeleton className="h-3 w-1/4 bg-gray-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
