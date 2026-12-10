"use client";

import { useId, useState } from "react";
import toast from "react-hot-toast";
import { toApiError } from "@/lib/api/apiError";
import { useCreateSpeakerMutation, useRemoveSpeakerMutation, useUpdateSpeakerMutation } from "../../api/adminApi";
import { IMAGE_ACCEPT, squareThumbnail } from "../../lib/files";
import { initials, plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminSpeaker } from "../../types";
import Dialog from "../ui/Dialog";
import { describedBy, Field, Input, TextArea } from "../ui/fields";
import { adminErrorMessage, FormError } from "../ui/states";
import { dangerButton, dangerSolidButton, primaryButton, secondaryButton, smallButton } from "../ui/styles";
import RemoveBlocked from "./RemoveBlocked";

interface SpeakerDialogProps {
  // Leave out to add a new speaker.
  speaker?: AdminSpeaker;
  // A new speaker's name to start from, e.g. what was typed in a search that found no one.
  initialName?: string;
  onClose: () => void;
  onSaved?: (speaker: AdminSpeaker) => void;
}

// Adds a speaker or edits (or removes) one: name, bio and photo. Used by Categories & speakers, and by the sermon
// forms' speaker search when the speaker isn't there yet.
export default function SpeakerDialog({ speaker, initialName = "", onClose, onSaved }: SpeakerDialogProps) {
  const photoId = useId();
  const [name, setName] = useState(speaker?.name ?? initialName);
  const [bio, setBio] = useState(speaker?.bio ?? "");
  const [imageUrl, setImageUrl] = useState<string | null>(speaker?.imageUrl ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [create, { isLoading: creating }] = useCreateSpeakerMutation();
  const [update, { isLoading: updating }] = useUpdateSpeakerMutation();
  const [remove, { isLoading: deleting }] = useRemoveSpeakerMutation();
  const [removing, setRemoving] = useState(false);

  const save = async () => {
    setErrors({});
    setFormError(null);
    if (!name.trim()) return setErrors({ name: "Give the speaker's name." });
    try {
      const input = { name: name.trim(), bio: bio.trim(), imageUrl };
      const saved = speaker ? await update({ id: speaker.id, input }).unwrap() : await create(input).unwrap();
      toast.success(speaker ? "Speaker saved" : `Added ${saved.name}`);
      onSaved?.(saved);
      onClose();
    } catch (failure) {
      const { details } = toApiError(failure);
      if (details) setErrors(Object.fromEntries(Object.entries(details).map(([field, messages]) => [field, `This ${messages[0]}.`])));
      setFormError(adminErrorMessage(failure));
    }
  };

  const confirmRemove = async () => {
    if (!speaker) return;
    setFormError(null);
    try {
      await remove(speaker.id).unwrap();
      toast.success(`Removed ${speaker.name}`);
      onClose();
    } catch (failure) {
      setFormError(adminErrorMessage(failure));
    }
  };

  if (removing && speaker) {
    // The API only removes a speaker with no sermons: those go to someone else first, from the Sermons list.
    if (speaker.sermonCount > 0) {
      return (
        <RemoveBlocked
          title={`Remove ${speaker.name}?`}
          description={`${plural(speaker.sermonCount, "sermon")} ${speaker.sermonCount === 1 ? "is" : "are"} still theirs. Give ${speaker.sermonCount === 1 ? "it" : "them"} another speaker first.`}
          href={ADMIN_ROUTES.sermonsWith({ speaker: speaker.id })}
          linkLabel={`Show ${speaker.sermonCount === 1 ? "their sermon" : "their sermons"}`}
          onBack={() => setRemoving(false)}
          onClose={onClose}
        />
      );
    }
    return (
      <Dialog
        open
        onOpenChange={(open) => !open && onClose()}
        title={`Remove ${speaker.name}?`}
        description="They have no sermons, so nothing else changes."
        footer={
          <>
            <button type="button" className={secondaryButton} onClick={() => setRemoving(false)}>
              Cancel
            </button>
            <button type="button" className={dangerSolidButton} disabled={deleting} onClick={() => void confirmRemove()}>
              {deleting ? "Removing…" : "Remove speaker"}
            </button>
          </>
        }
      >
        {formError ? <div className="pb-2"><FormError>{formError}</FormError></div> : null}
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={speaker ? `Edit ${speaker.name}` : "Add a speaker"}
      description={speaker ? plural(speaker.sermonCount, "sermon") : undefined}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primaryButton} disabled={creating || updating} onClick={() => void save()}>
            {creating || updating ? "Saving…" : speaker ? "Save" : "Add speaker"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        {formError && <FormError>{formError}</FormError>}
        <div className="flex items-center gap-4">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data URL from this browser
            <img src={imageUrl} alt="" className="size-16 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="flex size-16 items-center justify-center rounded-full bg-gray-100 text-lg font-semibold text-gray-600">
              {initials(name || "?")}
            </span>
          )}
          <div className="flex flex-wrap gap-2">
            <label htmlFor={photoId} className={`${smallButton} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-brand-500`}>
              {imageUrl ? "Replace photo" : "Add photo"}
              <input
                id={photoId}
                type="file"
                accept={IMAGE_ACCEPT}
                className="sr-only"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) setImageUrl(await squareThumbnail(file, 400).catch(() => imageUrl));
                }}
              />
            </label>
            {imageUrl && (
              <button type="button" className={smallButton} onClick={() => setImageUrl(null)}>
                Remove
              </button>
            )}
          </div>
        </div>
        <Field id="speaker-name" label="Name" error={errors.name}>
          <Input id="speaker-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} invalid={Boolean(errors.name)} aria-describedby={describedBy("speaker-name", errors.name)} />
        </Field>
        <Field id="speaker-bio" label="Bio (optional)" error={errors.bio}>
          <TextArea id="speaker-bio" rows={4} maxLength={400} value={bio} onChange={(event) => setBio(event.target.value)} />
        </Field>
        {speaker && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-100 bg-error-25 p-4">
            <p className="text-sm text-error-700">Remove this speaker from the app.</p>
            <button
              type="button"
              className={dangerButton}
              onClick={() => {
                setFormError(null);
                setRemoving(true);
              }}
            >
              Remove speaker
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
