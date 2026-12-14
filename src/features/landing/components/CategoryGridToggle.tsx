"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export interface CategoryGridItem {
  key: string;
  content: ReactNode;
}

// How many categories show before "See more", per breakpoint. Each is a whole number of rows of TopicGrid's columns:
// phones and tablets get four rows (2 and 3 columns), desktops two (4 and 5 columns). The class names are written out
// in full so Tailwind finds them.
const TIERS = [
  { limit: 8, show: "block", hide: "hidden" }, // 2 columns × 4 rows
  { limit: 12, show: "sm:block", hide: "sm:hidden" }, // 3 columns × 4 rows
  { limit: 8, show: "lg:block", hide: "lg:hidden" }, // 4 columns × 2 rows
  { limit: 10, show: "xl:block", hide: "xl:hidden" }, // 5 columns × 2 rows
];

// Hidden at the breakpoints where it's past the cut-off, shown at the rest.
function visibility(index: number) {
  return TIERS.map((tier) => (index < tier.limit ? tier.show : tier.hide)).join(" ");
}

// The button only where some categories are actually hidden.
function buttonVisibility(count: number) {
  return TIERS.map((tier) => (count > tier.limit ? tier.show : tier.hide)).join(" ");
}

// TopicGrid's list, cut to a few rows until "See more" is pressed. Every category is still in the HTML (hidden with
// CSS, not left out), so search engines see them all and nothing shifts when the page hydrates.
export default function CategoryGridToggle({ items, className }: { items: CategoryGridItem[]; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  const toggle = () => {
    setExpanded((open) => !open);
    // Folding the list back up pulls the button up the page; keep it in view so it isn't left far below.
    if (expanded) requestAnimationFrame(() => buttonRef.current?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <>
      <ul id={listId} className={className}>
        {items.map((item, index) => (
          <li key={item.key} className={expanded ? undefined : visibility(index)}>
            {item.content}
          </li>
        ))}
      </ul>

      <div className={`mt-6 text-center ${buttonVisibility(items.length)}`}>
        <button
          ref={buttonRef}
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          aria-controls={listId}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/40 px-5 py-2.5 text-sm font-medium text-foreground transition hover:border-brand-500/50 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          {expanded ? "Show less" : "See more"}
          {expanded ? (
            <ChevronUp className="size-4 text-brand-500" aria-hidden />
          ) : (
            <ChevronDown className="size-4 text-brand-500" aria-hidden />
          )}
        </button>
      </div>
    </>
  );
}
