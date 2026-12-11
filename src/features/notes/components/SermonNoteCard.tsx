"use client";

import { useState } from "react";
import { ChevronRight, NotebookPen, Plus } from "lucide-react";
import { useSession } from "@/features/auth/hooks/useSession";
import { openAccountPrompt } from "@/features/auth/store/accountPromptSlice";
import type { Sermon } from "@/features/sermons/types";
import { useAppDispatch } from "@/lib/store";
import { cn } from "@/lib/utils/cn";
import { Skeleton } from "@/shared/ui/skeleton/Skeleton";
import { useGetNoteQuery } from "../api/notesApi";
import { editedLabel } from "../lib/editedLabel";
import NoteSheet from "./NoteSheet";

const card = "flex w-full items-center gap-3 rounded-xl border border-border bg-surface/60 px-3.5 py-3 text-left transition hover:border-brand-500/40 hover:bg-surface";
const badge = "flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-500";

// The sermon page's way into your note on it (the full player has the other). With a note: the start of it and
// when it was last edited. Without: an invitation to write one. Either opens the same note sheet as the player.
// Guests are asked to create an account, as the player's Note button does.
export default function SermonNoteCard({ sermon, className }: { sermon: Sermon; className?: string }) {
  const dispatch = useAppDispatch();
  const { isSignedIn, isLoading: sessionLoading } = useSession();
  const { data: note, isLoading: noteLoading } = useGetNoteQuery(sermon.id, { skip: !isSignedIn });
  const [open, setOpen] = useState(false);
  // When the card was drawn, for "Edited 5 minutes ago". Read once (not on every render), so rendering stays pure.
  const [now] = useState(() => Date.now());

  const openNote = () => (isSignedIn ? setOpen(true) : dispatch(openAccountPrompt("note")));

  // Same height as the empty card, so nothing below jumps when it arrives.
  if (sessionLoading || (isSignedIn && noteLoading)) {
    return (
      <div aria-hidden className={cn(card, "hover:border-border hover:bg-surface/60", className)}>
        <Skeleton className="size-8 rounded-lg" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-3 w-44" />
        </div>
      </div>
    );
  }

  const edited = note ? editedLabel(note.updatedAt ?? note.createdAt, now) : null;

  return (
    <>
      {note ? (
        <button type="button" onClick={openNote} className={cn(card, "items-start", className)}>
          <span className={badge}>
            <NotebookPen className="size-4" strokeWidth={1.75} aria-hidden />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-foreground">Your note</span>
              <span className="inline-flex items-center gap-0.5 text-[13px] font-medium text-brand-500">
                Edit
                <ChevronRight className="size-3.5" aria-hidden />
              </span>
            </span>
            {/* The note as plain text, its first two lines. */}
            <span className="line-clamp-2 whitespace-pre-line text-[13px] leading-relaxed text-muted">{note.text}</span>
            {edited && <span className="mt-0.5 text-[11px] text-gray-400">{edited}</span>}
          </span>
        </button>
      ) : (
        <button type="button" onClick={openNote} className={cn(card, className)}>
          <span className={badge}>
            <NotebookPen className="size-4" strokeWidth={1.75} aria-hidden />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold text-foreground">Add a note</span>
            <span className="text-[13px] text-muted">Jot down what stands out as you listen.</span>
          </span>
          <Plus className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      )}
      {isSignedIn && <NoteSheet open={open} onOpenChange={setOpen} sermon={sermon} />}
    </>
  );
}
