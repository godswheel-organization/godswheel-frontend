import { ChevronDown } from "lucide-react";
import type { SelectOption } from "./SelectField";

interface InlineSelectProps<T extends string> {
  id: string;
  // Shown before the value, e.g. "Sort:". Visually hidden when `hideLabel` (the options say it all).
  label: string;
  hideLabel?: boolean;
  value: T;
  options: (SelectOption & { value: T })[];
  onChange: (value: T) => void;
}

// A select that reads as plain text ("Sort: Relevance ⌄", "Newest first ⌄"), for list toolbars.
// A little smaller on phones. The text you see is a copy; the real select sits invisibly on top
// at 16px, because iOS zooms the page into any select smaller than that when it is tapped.
export default function InlineSelect<T extends string>({ id, label, hideLabel, value, options, onChange }: InlineSelectProps<T>) {
  const current = options.find((option) => option.value === value)?.label ?? value;

  return (
    <div className="flex items-center gap-1 text-sm text-foreground sm:text-base">
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </label>
      {/* The keyboard focus mark, as before: the value is underlined while the select has focus. */}
      <div className="relative flex items-center underline-offset-4 has-[select:focus-visible]:underline">
        <span aria-hidden className="py-1 pr-6 font-medium sm:pr-7">
          {current}
        </span>
        <ChevronDown className="pointer-events-none absolute right-0 size-4 text-muted" aria-hidden />
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value as T)}
          className="absolute inset-0 w-full cursor-pointer appearance-none border-0 bg-transparent bg-none p-0 text-base text-transparent opacity-0 focus:outline-none focus:ring-0 [&>option]:bg-surface [&>option]:text-foreground"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
