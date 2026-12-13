"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { toApiError } from "@/lib/api/apiError";
import { useCreateCategoryMutation, useRemoveCategoryMutation, useUpdateCategoryMutation } from "../../api/adminApi";
import { ADMIN_FEATURES } from "../../lib/features";
import { plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminCategory } from "../../types";
import Dialog from "../ui/Dialog";
import { describedBy, Field, Input, TextArea } from "../ui/fields";
import { adminErrorMessage, FormError } from "../ui/states";
import { dangerButton, dangerSolidButton, primaryButton, secondaryButton } from "../ui/styles";
import RemoveBlocked from "./RemoveBlocked";

interface CategoryDialogProps {
  // Leave out to add a new category.
  category?: AdminCategory;
  // A new category's name to start from, e.g. what was typed in a search that found none.
  initialName?: string;
  onClose: () => void;
  onSaved?: (category: AdminCategory) => void;
}

// Adds a category or edits (or removes) one: name and description. Used by Categories & speakers, and by the sermon
// forms' category search when the category isn't there yet.
export default function CategoryDialog({ category, initialName = "", onClose, onSaved }: CategoryDialogProps) {
  const [name, setName] = useState(category?.name ?? initialName);
  const [description, setDescription] = useState(category?.description ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [create, { isLoading: creating }] = useCreateCategoryMutation();
  const [update, { isLoading: updating }] = useUpdateCategoryMutation();
  const [remove, { isLoading: deleting }] = useRemoveCategoryMutation();

  const fail = (failure: unknown) => {
    const { details } = toApiError(failure);
    if (details) setErrors(Object.fromEntries(Object.entries(details).map(([field, messages]) => [field, `This ${messages[0]}.`])));
    setFormError(adminErrorMessage(failure));
  };

  const save = async () => {
    setErrors({});
    setFormError(null);
    if (!name.trim()) return setErrors({ name: "Give the category a name." });
    try {
      const input = { name: name.trim(), description: description.trim() };
      const saved = category ? await update({ id: category.id, input }).unwrap() : await create(input).unwrap();
      toast.success(category ? "Category saved" : `Added “${saved.name}”`);
      onSaved?.(saved);
      onClose();
    } catch (failure) {
      fail(failure);
    }
  };

  const confirmRemove = async () => {
    if (!category) return;
    setFormError(null);
    try {
      await remove(category.id).unwrap();
      toast.success(`Removed “${category.name}”`);
      onClose();
    } catch (failure) {
      fail(failure);
    }
  };

  if (removing && category) {
    // The API only removes an empty category: its sermons move to another one first, from the Sermons list.
    if (category.sermonCount > 0) {
      return (
        <RemoveBlocked
          title={`Remove “${category.name}”?`}
          description={`${plural(category.sermonCount, "sermon")} ${category.sermonCount === 1 ? "is" : "are"} still in this category. Move ${category.sermonCount === 1 ? "it" : "them"} to another category first, so nothing disappears from the chips.`}
          href={ADMIN_ROUTES.sermonsWith({ category: category.id })}
          linkLabel={`Show ${category.sermonCount === 1 ? "its sermon" : "its sermons"}`}
          onBack={() => setRemoving(false)}
          onClose={onClose}
        />
      );
    }
    return (
      <Dialog
        open
        onOpenChange={(open) => !open && onClose()}
        title={`Remove “${category.name}”?`}
        description="No sermons are in this category, so nothing else changes."
        footer={
          <>
            <button type="button" className={secondaryButton} onClick={() => setRemoving(false)}>
              Cancel
            </button>
            <button type="button" className={dangerSolidButton} disabled={deleting} onClick={() => void confirmRemove()}>
              {deleting ? "Removing…" : "Remove category"}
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
      title={category ? `Edit “${category.name}”` : "New category"}
      description={category ? `${plural(category.sermonCount, "sermon")} · its address in the app stays /sermons?category=${category.slug}` : ADMIN_FEATURES.categoryOrder ? "It's added at the end of the chips. Move it up from the list." : "It's added at the end of the chips."}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primaryButton} disabled={creating || updating} onClick={() => void save()}>
            {creating || updating ? "Saving…" : category ? "Save" : "Add category"}
          </button>
        </>
      }
    >
      <form
        className="flex flex-col gap-5 pb-2"
        onSubmit={(event) => {
          event.preventDefault();
          // Portalled out of the page, but React still bubbles it to any form the picker that opened it sits in.
          event.stopPropagation();
          void save();
        }}
      >
        {formError && <FormError>{formError}</FormError>}
        <Field id="category-name" label="Name" error={errors.name}>
          <Input id="category-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} invalid={Boolean(errors.name)} aria-describedby={describedBy("category-name", errors.name)} />
        </Field>
        <Field id="category-description" label="Description (optional)" hint="Shown on the category's page in the app." error={errors.description}>
          <TextArea id="category-description" rows={3} maxLength={400} value={description} onChange={(event) => setDescription(event.target.value)} aria-describedby={describedBy("category-description", errors.description, true)} />
        </Field>
        {category && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-100 bg-error-25 p-4">
            <p className="text-sm text-error-700">Remove this category from the app.</p>
            <button type="button" className={dangerButton} onClick={() => setRemoving(true)}>
              Remove category
            </button>
          </div>
        )}
        <button type="submit" className="sr-only" tabIndex={-1}>
          Save
        </button>
      </form>
    </Dialog>
  );
}
