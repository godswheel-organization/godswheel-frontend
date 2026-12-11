"use client";

import type { ReactNode } from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useReturnFocus } from "@/shared/ui/modal/useReturnFocus";
import { iconButton } from "./styles";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  // The buttons along the bottom.
  footer?: ReactNode;
  wide?: boolean;
  // Buttons beside the close button, e.g. to minimize.
  actions?: ReactNode;
}

// A centred dialog. Radix traps focus, closes on Escape and locks the page's scrolling.
export default function Dialog({ open, onOpenChange, title, description, children, footer, wide, actions }: DialogProps) {
  const returnFocus = useReturnFocus();
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-[2px] motion-safe:data-[state=open]:animate-fade-in" />
        <RadixDialog.Content
          {...returnFocus}
          aria-describedby={undefined}
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[min(90dvh,48rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-white shadow-theme-xl focus:outline-none motion-safe:data-[state=open]:animate-fade-in",
            wide ? "max-w-2xl" : "max-w-md"
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-6 sm:pt-6">
            <div className="min-w-0">
              <RadixDialog.Title className="text-lg font-semibold text-foreground">{title}</RadixDialog.Title>
              {description && <div className="mt-1 text-sm text-muted">{description}</div>}
            </div>
            <div className="-mr-2 -mt-1 flex shrink-0 items-center gap-1">
              {actions}
              <RadixDialog.Close aria-label="Close" className={iconButton}>
                <X className="size-5" aria-hidden />
              </RadixDialog.Close>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 sm:px-6">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-border px-5 py-4 sm:px-6">{footer}</div>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
