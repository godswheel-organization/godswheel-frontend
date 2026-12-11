"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { useBulkUpdateSermonsMutation, useDeleteSermonsMutation } from "../../api/adminApi";
import { plural } from "../../lib/format";
import type { AdminCategory, AdminSermon, AdminSpeaker, BulkSermonAction } from "../../types";
import SpeakerPicker from "../sermon-editor/SpeakerPicker";
import Dialog from "../ui/Dialog";
import { Field, Select } from "../ui/fields";
import { adminErrorMessage, FormError } from "../ui/states";
import { dangerButton, dangerSolidButton, primaryButton, secondaryButton, smallButton } from "../ui/styles";

type Open = "category" | "speaker" | "unpublish" | "delete" | null;

// Shown while rows are ticked: change them all at once.
export default function BulkBar({
  ids,
  sermons,
  categories,
  speakers,
  onDone,
}: {
  ids: string[];
  sermons: AdminSermon[];
  categories: AdminCategory[];
  speakers: AdminSpeaker[];
  onDone: () => void;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [choice, setChoice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [bulkUpdate, { isLoading }] = useBulkUpdateSermonsMutation();
  const [deleteSermons, { isLoading: deleting }] = useDeleteSermonsMutation();
  const anyLive = sermons.some((s) => s.status !== "draft");
  const allDrafts = sermons.length > 0 && sermons.every((s) => s.status === "draft");

  const show = (which: Open) => {
    setChoice("");
    setError(null);
    setOpen(which);
  };

  const run = async (action: BulkSermonAction, done: string) => {
    setError(null);
    try {
      const { updated } = await bulkUpdate(action).unwrap();
      toast.success(`${done} · ${plural(updated, "sermon")}`);
      setOpen(null);
      onDone();
    } catch (failure) {
      setError(adminErrorMessage(failure));
    }
  };

  // One request for all of them (DELETE /admin/sermons/bulk): if any is missing, none are deleted.
  const remove = async () => {
    setError(null);
    try {
      const { deleted } = await deleteSermons(ids).unwrap();
      toast.success(`Deleted ${plural(deleted, "sermon")}`);
      setOpen(null);
      onDone();
    } catch (failure) {
      setError(adminErrorMessage(failure, "Couldn't delete them. Nothing was deleted; try again."));
    }
  };
  const titles = sermons.slice(0, 5).map((sermon) => sermon.title);
  const moreTitles = ids.length - titles.length;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-3.5">
      <p className="font-semibold text-foreground" aria-live="polite">
        {ids.length} selected
      </p>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" className={smallButton} onClick={() => show("category")}>
          Set category
        </button>
        <button type="button" className={smallButton} onClick={() => show("speaker")}>
          Change speaker
        </button>
        {allDrafts ? (
          <button type="button" className={smallButton} disabled={isLoading} onClick={() => void run({ action: "publish", ids }, "Published")}>
            Publish
          </button>
        ) : (
          <button type="button" className={smallButton} disabled={!anyLive} onClick={() => show("unpublish")}>
            Unpublish
          </button>
        )}
        <button type="button" className={dangerButton} onClick={() => show("delete")}>
          Delete
        </button>
        <button type="button" className={smallButton} onClick={onDone}>
          Clear
        </button>
      </div>

      <Dialog
        open={open === "category"}
        onOpenChange={(next) => !next && setOpen(null)}
        title={`Set category for ${plural(ids.length, "sermon")}`}
        description="It becomes each sermon's main category. Any others they have stay."
        footer={
          <>
            <button type="button" className={secondaryButton} onClick={() => setOpen(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={primaryButton}
              disabled={!choice || isLoading}
              onClick={() => void run({ action: "set_category", ids, categoryId: choice }, "Category set")}
            >
              {isLoading ? "Saving…" : "Set category"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          {error && <FormError>{error}</FormError>}
          <Field id="bulk-category" label="Category">
            <Select id="bulk-category" value={choice} onChange={(event) => setChoice(event.target.value)}>
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Dialog>

      <Dialog
        open={open === "speaker"}
        onOpenChange={(next) => !next && setOpen(null)}
        title={`Change speaker for ${plural(ids.length, "sermon")}`}
        footer={
          <>
            <button type="button" className={secondaryButton} onClick={() => setOpen(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={primaryButton}
              disabled={!choice || isLoading}
              onClick={() => void run({ action: "change_speaker", ids, speakerId: choice }, "Speaker changed")}
            >
              {isLoading ? "Saving…" : "Change speaker"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          {error && <FormError>{error}</FormError>}
          <Field id="bulk-speaker" label="Speaker">
            <SpeakerPicker id="bulk-speaker" speakers={speakers} value={choice || null} onChange={(speakerId) => setChoice(speakerId ?? "")} inline />
          </Field>
        </div>
      </Dialog>

      <Dialog
        open={open === "unpublish"}
        onOpenChange={(next) => !next && setOpen(null)}
        title={`Unpublish ${plural(ids.length, "sermon")}?`}
        description="They become drafts: listeners stop seeing them straight away. Nothing is deleted, and you can publish them again."
        footer={
          <>
            <button type="button" className={secondaryButton} onClick={() => setOpen(null)}>
              Cancel
            </button>
            <button type="button" className={primaryButton} disabled={isLoading} onClick={() => void run({ action: "unpublish", ids }, "Unpublished")}>
              {isLoading ? "Unpublishing…" : "Unpublish"}
            </button>
          </>
        }
      >
        {error ? <FormError>{error}</FormError> : <span />}
      </Dialog>

      <Dialog
        open={open === "delete"}
        onOpenChange={(next) => !next && !deleting && setOpen(null)}
        title={`Delete ${plural(ids.length, "sermon")}?`}
        description="They're removed for good: from Browse, Search, listeners' saved lists and Home, with their audio. To hide them for now instead, unpublish them."
        footer={
          <>
            <button type="button" className={secondaryButton} disabled={deleting} onClick={() => setOpen(null)}>
              Cancel
            </button>
            <button type="button" className={dangerSolidButton} disabled={deleting} onClick={() => void remove()}>
              {deleting ? "Deleting…" : `Delete ${plural(ids.length, "sermon")}`}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3 pb-2">
          {error && <FormError>{error}</FormError>}
          {titles.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm text-foreground">
              {titles.map((title, index) => (
                <li key={index} className="truncate">
                  {title}
                </li>
              ))}
              {moreTitles > 0 && <li className="text-muted">and {moreTitles} more</li>}
            </ul>
          )}
        </div>
      </Dialog>
    </div>
  );
}
