"use client";

import { useState } from "react";
import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminSermon } from "../../types";
import { iconButton } from "../ui/styles";
import DeleteSermonDialog from "./DeleteSermonDialog";

const item =
  "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm text-foreground outline-none data-highlighted:bg-gray-100";

// A sermon row's actions: open its admin page, edit it, or delete it (after a confirm).
export default function SermonRowMenu({ sermon, onDeleted }: { sermon: AdminSermon; onDeleted?: (id: string) => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <>
      {/* Not modal, so the delete dialog can open straight from the menu without Radix leaving the page unclickable. */}
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger className={cn(iconButton, "data-[state=open]:bg-gray-100 data-[state=open]:text-foreground")}>
          <MoreHorizontal className="size-5" aria-hidden />
          <span className="sr-only">Actions for {sermon.title}</span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-44 rounded-xl border border-border bg-white p-1.5 shadow-theme-lg">
            <DropdownMenu.Item asChild>
              <Link href={ADMIN_ROUTES.sermon(sermon.id)} className={item}>
                <Eye className="size-4 text-gray-500" aria-hidden />
                View
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link href={ADMIN_ROUTES.editSermon(sermon.id)} className={item}>
                <Pencil className="size-4 text-gray-500" aria-hidden />
                Edit
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item onSelect={() => setConfirmDelete(true)} className={cn(item, "text-error-700 data-highlighted:bg-error-50")}>
              <Trash2 className="size-4" aria-hidden />
              Delete
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <DeleteSermonDialog sermon={sermon} open={confirmDelete} onOpenChange={setConfirmDelete} onDeleted={onDeleted} />
    </>
  );
}
