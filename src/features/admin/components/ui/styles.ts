// The admin side's controls, as class strings (for <button>, <Link> and <label> alike).
const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50";

// The one main action on a screen.
export const primaryButton = `${base} min-h-11 rounded-xl bg-brand-500 px-5 text-[0.9375rem] font-semibold text-white hover:bg-brand-600`;
// Everything else.
export const secondaryButton = `${base} min-h-11 rounded-xl border border-gray-300 bg-white px-4 text-[0.9375rem] text-foreground hover:bg-gray-50`;
// Row and card actions ("Assign", "Review", "Set category").
export const smallButton = `${base} min-h-10 rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-foreground hover:bg-gray-50`;
export const dangerButton = `${base} min-h-10 rounded-[10px] border border-error-200 bg-white px-4 text-sm text-error-700 hover:bg-error-50`;
export const dangerSolidButton = `${base} min-h-11 rounded-xl bg-error-600 px-5 text-[0.9375rem] font-semibold text-white hover:bg-error-700`;
// Inline text actions ("Edit", "All sermons").
export const textLink = "font-medium text-foreground underline underline-offset-4 transition hover:text-brand-500";
export const iconButton = `${base} size-9 rounded-lg text-muted hover:bg-gray-100 hover:text-foreground`;

export const inputBase =
  "block w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-base text-foreground shadow-theme-xs placeholder:text-gray-400 transition focus:border-brand-300 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-gray-50 disabled:text-gray-500 sm:text-[0.9375rem]";
export const invalidInput = "border-error-300 focus:border-error-300 focus:ring-error-100";
