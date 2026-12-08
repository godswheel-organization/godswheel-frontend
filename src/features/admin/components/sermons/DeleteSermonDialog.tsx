"use client";

import toast from "react-hot-toast";
import { useDeleteSermonMutation } from "../../api/adminApi";
import type { AdminSermon } from "../../types";
import Dialog from "../ui/Dialog";
import { adminErrorMessage } from "../ui/states";
import { dangerSolidButton, secondaryButton } from "../ui/styles";

interface DeleteSermonDialogProps {
  sermon: Pick<AdminSermon, "id" | "title">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (id: string) => void;
}

// The confirm before a sermon is deleted for good, from the list's menu, its page or the editor.
export default function DeleteSermonDialog({ sermon, open, onOpenChange, onDeleted }: DeleteSermonDialogProps) {
  const [deleteSermon, { isLoading: deleting }] = useDeleteSermonMutation();

  const remove = async () => {
    try {
      await deleteSermon(sermon.id).unwrap();
      onOpenChange(false);
      toast.success(`Deleted “${sermon.title}”`);
      onDeleted?.(sermon.id);
    } catch (failure) {
      toast.error(adminErrorMessage(failure, "Couldn't delete it. Try again."));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete “${sermon.title}”?`}
      description="It's removed for good: from Browse, Search, listeners' saved lists and Home. To hide it for now instead, set it to Draft."
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="button" className={dangerSolidButton} disabled={deleting} onClick={() => void remove()}>
            {deleting ? "Deleting…" : "Delete sermon"}
          </button>
        </>
      }
    >
      <span />
    </Dialog>
  );
}
