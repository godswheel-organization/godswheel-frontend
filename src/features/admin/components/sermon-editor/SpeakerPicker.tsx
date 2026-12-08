"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { plural } from "../../lib/format";
import type { AdminSpeaker } from "../../types";
import SpeakerDialog from "../library/SpeakerDialog";
import { inputBase, invalidInput } from "../ui/styles";

interface SpeakerPickerProps {
  id: string;
  speakers: AdminSpeaker[];
  value: string | null;
  onChange: (speakerId: string | null) => void;
  // The list's choice of no speaker, e.g. "No speaker yet". Leave out when a speaker must be picked.
  noneLabel?: string;
  invalid?: boolean;
  // The id of the error under the box, if any.
  describedBy?: string;
  disabled?: boolean;
  // While the speakers are still loading: says so, and holds back "Add" so no one adds a speaker who's already there.
  loading?: boolean;
  // Opens the list in the flow, pushing what's below down: for a short dialog, which would cut a floating list off.
  inline?: boolean;
}

// Folds case and accents, so "beni" finds "Béni".
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// A speaker, found by typing part of the name: the list runs to dozens of names, too many to scroll a select for.
// A combobox in the WAI-ARIA pattern: focus stays in the box, the arrow keys move through the list, Enter picks.
// A name that isn't there yet can be added on the spot: the last option opens "Add a speaker" with it filled in, and
// the new speaker is picked once saved.
export default function SpeakerPicker({ id, speakers, value, onChange, noneLabel, invalid, describedBy, disabled, inline, loading }: SpeakerPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  // The name to start "Add a speaker" from, while that dialog is open.
  const [adding, setAdding] = useState<string | null>(null);
  // Shown until the speakers list reloads with them in it.
  const [added, setAdded] = useState<AdminSpeaker | null>(null);
  // The dialog hands focus back to the box as it closes; that shouldn't open the list again.
  const quietFocus = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = speakers.find((speaker) => speaker.id === value) ?? (added?.id === value ? added : undefined);
  const typed = query.trim();
  const words = fold(typed);
  const matches = speakers.filter((speaker) => fold(speaker.name).includes(words));
  // "Add" is offered for any name typed that isn't a speaker already (case and accents aside).
  const canAdd = !loading && Boolean(words) && !speakers.some((speaker) => fold(speaker.name) === words);
  // The "none" choice is offered until something is typed.
  const options: Option[] = [
    ...(noneLabel && !words ? [{ kind: "none" as const, id: null, name: noneLabel }] : []),
    ...matches.map((speaker) => ({ kind: "speaker" as const, id: speaker.id, name: speaker.name, count: speaker.sermonCount })),
    ...(canAdd ? [{ kind: "add" as const, id: null, name: typed }] : []),
  ];
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;

  const show = () => {
    if (quietFocus.current) {
      quietFocus.current = false;
      return;
    }
    if (open || disabled) return;
    setQuery("");
    // Starts on the current choice (the "none" row, when there is one, comes first).
    const index = speakers.findIndex((speaker) => speaker.id === value);
    setActive(noneLabel ? index + 1 : Math.max(0, index));
    setOpen(true);
  };

  const pick = (index: number) => {
    const option = options[index];
    if (!option) return;
    setOpen(false);
    if (option.kind === "add") {
      quietFocus.current = true;
      setAdding(option.name);
    } else onChange(option.id);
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
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? optionId(active) : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          value={open ? query : (selected?.name ?? "")}
          placeholder={!open && loading ? "Loading speakers…" : open ? "Search speakers" : "Search or add a speaker"}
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
        <div className={cn("mt-1.5 overflow-hidden rounded-xl border border-border bg-white", inline ? "shadow-theme-xs" : "absolute inset-x-0 top-full z-30 shadow-theme-lg")}>
          {loading && (
            <p className="px-4 pb-1 pt-3 text-sm text-muted" role="status">
              Loading speakers…
            </p>
          )}
          {!loading && matches.length === 0 && words && (
            <p className="border-b border-border px-4 py-2.5 text-sm text-muted" role="status">
              No speaker called &ldquo;{typed}&rdquo; yet.
            </p>
          )}
          <ul ref={listRef} id={listId} role="listbox" aria-label="Speakers" className="max-h-64 overflow-y-auto p-1.5">
            {options.map((option, index) => (
              <li
                key={option.kind === "speaker" ? option.id : option.kind}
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
                  option.kind === "none" ? "text-muted" : option.kind === "add" ? "font-medium text-brand-600" : "text-foreground",
                  option.kind === "add" && matches.length > 0 && "mt-1"
                )}
              >
                {option.kind === "add" ? (
                  <>
                    <Plus className="size-4 shrink-0" aria-hidden />
                    {/* Wraps rather than truncating: the name typed is the point of the row. */}
                    <span className="min-w-0 flex-1 break-words py-2">Add &ldquo;{option.name}&rdquo; as a new speaker</span>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate">{option.name}</span>
                    {option.count !== undefined && <span className="shrink-0 text-xs text-muted">{plural(option.count, "sermon")}</span>}
                    <Check className={cn("size-4 shrink-0 text-brand-500", option.id !== value && "invisible")} aria-hidden />
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {adding !== null && (
        <SpeakerDialog
          initialName={adding}
          onClose={() => {
            setAdding(null);
            // Focus normally comes back to the box (which clears this); if it doesn't, the next focus must still open the list.
            window.setTimeout(() => (quietFocus.current = false), 100);
          }}
          onSaved={(speaker) => {
            setAdded(speaker);
            onChange(speaker.id);
          }}
        />
      )}
    </div>
  );
}

type Option =
  | { kind: "none"; id: null; name: string; count?: undefined }
  | { kind: "speaker"; id: string; name: string; count: number }
  | { kind: "add"; id: null; name: string; count?: undefined };
