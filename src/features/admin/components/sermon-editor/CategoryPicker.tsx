"use client";

import { X } from "lucide-react";
import type { AdminCategory } from "../../types";
import { Select } from "../ui/fields";

// The sermon's categories as chips (the first is the main one), and a list to add another.
export default function CategoryPicker({ value, categories, onChange }: { value: string[]; categories: AdminCategory[]; onChange: (next: string[]) => void }) {
  const chosen = value.map((id) => categories.find((c) => c.id === id)).filter((c): c is AdminCategory => Boolean(c));
  const remaining = categories.filter((c) => !value.includes(c.id));

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby="categories-hint">
      <legend className="text-sm font-medium text-gray-700">Categories</legend>
      <div className="flex flex-wrap items-center gap-2">
        {chosen.map((category, index) => (
          <span key={category.id} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-brand-200 bg-brand-50 pl-3.5 pr-1 text-sm font-medium text-brand-700">
            {category.name}
            {index === 0 && chosen.length > 1 && <span className="text-xs font-normal text-brand-500">· main</span>}
            <button
              type="button"
              onClick={() => onChange(value.filter((id) => id !== category.id))}
              className="flex size-7 items-center justify-center rounded-full transition hover:bg-brand-100"
              aria-label={`Remove ${category.name}`}
            >
              <X className="size-4" aria-hidden />
            </button>
          </span>
        ))}
        {remaining.length > 0 && (
          <Select
            aria-label="Add category"
            value=""
            onChange={(event) => event.target.value && onChange([...value, event.target.value])}
            className="w-auto min-w-44"
          >
            <option value="">+ Add category</option>
            {remaining.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      <p id="categories-hint" className="text-xs text-muted">
        {chosen.length === 0 ? "With none, the sermon shows under no chip in the app." : "The first is the main one: it picks the artwork when there's no thumbnail."}
      </p>
    </fieldset>
  );
}
