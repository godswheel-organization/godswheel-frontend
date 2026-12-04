"use client";

import { cn } from "@/lib/utils/cn";
import { BIBLE_VERSIONS, type BibleVersionId } from "../lib/versions";

interface VersionSwitchProps {
  value: BibleVersionId;
  onChange: (version: BibleVersionId) => void;
  className?: string;
}

// KJV | BSB: a two-way toggle, each side naming its translation in full for screen readers.
export default function VersionSwitch({ value, onChange, className }: VersionSwitchProps) {
  return (
    // A little smaller on phones.
    <div role="group" aria-label="Bible version" className={cn("inline-flex rounded-full border border-border p-0.5 sm:p-1", className)}>
      {BIBLE_VERSIONS.map((version) => {
        const active = version.id === value;
        return (
          <button
            key={version.id}
            type="button"
            aria-pressed={active}
            aria-label={version.name}
            title={version.name}
            onClick={() => onChange(version.id)}
            className={cn(
              "min-h-7 rounded-full px-3 text-xs font-semibold transition sm:min-h-8 sm:px-4 sm:text-sm",
              active ? "bg-brand-500 text-on-brand" : "text-muted hover:text-foreground"
            )}
          >
            {version.label}
          </button>
        );
      })}
    </div>
  );
}
