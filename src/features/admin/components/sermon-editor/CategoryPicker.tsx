"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { fold, plural } from "../../lib/format";
import type { AdminCategory } from "../../types";
import CategoryDialog from "../library/CategoryDialog";
import { inputBase, invalidInput } from "../ui/styles";

// The sermon's categories as chips (the first is the main one), and a box to find another by typing part of its name.
// A combobox in the WAI-ARIA pattern, like the speaker search: focus stays in the box, the arrow keys move through the
// list, Enter picks. A name that isn't there yet can be added on the spot: the last option opens "New category" with it
// filled in, and the new category is chosen once saved.
export default function CategoryPicker({
  id = "categories",
  value,
  categories,
  onChange,
  loading,
  error,
}: {
  // Prefixes its ids, so several pickers can share a page (one per file in the bulk upload).
  id?: string;
  value: string[];
  categories: AdminCategory[];
  onChange: (next: string[]) => void;
  // While the categories are still loading: says so, and holds back "Add" so no one adds a category that's already there.
  loading?: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  // The name to start "New category" from, while that dialog is open.
  const [adding, setAdding] = useState<string | null>(null);
  // Categories added here, shown until the categories list reloads with them in it.
  const [added, setAdded] = useState<AdminCategory[]>([]);
  // The dialog hands focus back to the box as it closes; that shouldn't open the list again.
  const quietFocus = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);

  const known = [...categories, ...added.filter((category) => !categories.some((other) => other.id === category.id))];
  const chosen = value.map((categoryId) => known.find((category) => category.id === categoryId)).filter((category): category is AdminCategory => Boolean(category));
  const typed = query.trim();
  const words = fold(typed);
  const matches = known.filter((category) => !value.includes(category.id) && fold(category.name).includes(words));
  // "Add" is offered for any name typed that isn't a category already (case and accents aside).
  const canAdd = !loading && Boolean(words) && !known.some((category) => fold(category.name) === words);
  const options: Option[] = [
    ...matches.map((category) => ({ kind: "category" as const, id: category.id, name: category.name, count: category.sermonCount })),
    ...(canAdd ? [{ kind: "add" as const, id: null, name: typed }] : []),
  ];
  const alreadyChosen = Boolean(words) && chosen.some((category) => fold(category.name) === words);
  const invalid = Boolean(error) && chosen.length === 0;
  const boxId = `${id}-search`;
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const hintId = error ? `${id}-error` : `${id}-hint`;

  const show = () => {
    if (quietFocus.current) {
      quietFocus.current = false;
      return;
    }
    if (open || loading) return;
    setActive(0);
    setOpen(true);
  };

  const pick = (index: number) => {
    const option = options[index];
    if (!option) return;
    setQuery("");
    setActive(0);
    if (option.kind === "add") {
      setOpen(false);
      quietFocus.current = true;
      setAdding(option.name);
    } else {
      // The list stays open, to choose another.
      onChange([...value, option.id]);
    }
  };

  // Escape closes the list, not the dialog it may sit in: Radix listens on the document while capturing, so this
  // listens on the window, which comes first.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (options.length ? (current + step + options.length) % options.length : 0));
    } else if (event.key === "Enter") {
      if (!open) return;
      // Picks rather than submitting the form around it.
      event.preventDefault();
      pick(active);
    } else if (event.key === "Backspace" && !query && value.length > 0) {
      // An empty box: takes off the last chip, as in most tag inputs.
      onChange(value.slice(0, -1));
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={hintId}>
      <legend className="text-sm font-medium text-gray-700">Categories</legend>
      {chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chosen.map((category, index) => (
            <span key={category.id} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-brand-200 bg-brand-50 pl-3.5 pr-1 text-sm font-medium text-brand-700">
              {category.name}
              {index === 0 && chosen.length > 1 && <span className="text-xs font-normal text-brand-500">· main</span>}
              <button
                type="button"
                onClick={() => onChange(value.filter((categoryId) => categoryId !== category.id))}
                className="flex size-7 items-center justify-center rounded-full transition hover:bg-brand-100"
                aria-label={`Remove ${category.name}`}
              >
                <X className="size-4" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative sm:max-w-sm">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden />
          <input
            id={boxId}
            type="text"
            role="combobox"
            aria-label="Add category"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && options[active] ? optionId(active) : undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={hintId}
            autoComplete="off"
            spellCheck={false}
            disabled={loading}
            value={query}
            placeholder={loading ? "Loading categories…" : chosen.length ? "Add another category" : "Search or add a category"}
            onFocus={show}
            onClick={show}
            onBlur={() => setOpen(false)}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            className={cn(inputBase, "pl-10 pr-10", invalid && invalidInput)}
          />
          <ChevronDown
            className={cn("pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-500 transition", open && "rotate-180")}
            aria-hidden
          />
        </div>

        {open && (
          <div className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-border bg-white shadow-theme-lg">
            {options.length === 0 && (
              <p className="px-4 py-2.5 text-sm text-muted" role="status">
                {alreadyChosen ? `“${typed}” is already chosen.` : words ? `No category called “${typed}”.` : "Every category is chosen."}
              </p>
            )}
            {matches.length === 0 && canAdd && (
              <p className="border-b border-border px-4 py-2.5 text-sm text-muted" role="status">
                No category called &ldquo;{typed}&rdquo; yet.
              </p>
            )}
            <ul ref={listRef} id={listId} role="listbox" aria-label="Categories" className="max-h-64 overflow-y-auto p-1.5 empty:hidden">
              {options.map((option, index) => (
                <li
                  key={option.kind === "category" ? option.id : option.kind}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  // Keeps focus in the box, so blur doesn't close the list before the click lands.
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setActive(index)}
                  onClick={() => pick(index)}
                  className={cn(
                    "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-[0.9375rem]",
                    index === active && "bg-gray-100",
                    option.kind === "add" ? "font-medium text-brand-600" : "text-foreground",
                    option.kind === "add" && matches.length > 0 && "mt-1"
                  )}
                >
                  {option.kind === "add" ? (
                    <>
                      <Plus className="size-4 shrink-0" aria-hidden />
                      {/* Wraps rather than truncating: the name typed is the point of the row. */}
                      <span className="min-w-0 flex-1 break-words py-2">Add &ldquo;{option.name}&rdquo; as a new category</span>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate">{option.name}</span>
                      <span className="shrink-0 text-xs text-muted">{plural(option.count, "sermon")}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {error ? (
        <p id={`${id}-error`} className="text-sm text-error-600">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {chosen.length === 0 ? "At least one. The first you choose is the main one." : "The first is the main one: it picks the artwork when there's no thumbnail."}
        </p>
      )}

      {adding !== null && (
        <CategoryDialog
          initialName={adding}
          onClose={() => {
            setAdding(null);
            // Focus normally comes back to the box (which clears this); if it doesn't, the next focus must still open the list.
            window.setTimeout(() => (quietFocus.current = false), 100);
          }}
          onSaved={(category) => {
            setAdded((current) => [...current, category]);
            onChange([...value, category.id]);
          }}
        />
      )}
    </fieldset>
  );
}

type Option = { kind: "category"; id: string; name: string; count: number } | { kind: "add"; id: null; name: string; count?: undefined };
