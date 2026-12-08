import { Cross } from "lucide-react";

// The admin side's mark: a cross in a pale blue tile, "GodsWheel" over "ADMIN".
export default function AdminBrand() {
  return (
    <span className="flex items-center gap-3">
      <span className="flex size-10 items-center justify-center rounded-xl border border-gray-300 bg-brand-50 text-brand-500">
        <Cross className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[1.0625rem] font-semibold text-foreground">GodsWheel</span>
        <span className="text-xs uppercase tracking-[0.08em] text-muted">Admin</span>
      </span>
    </span>
  );
}
