"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { toApiError } from "@/lib/api/apiError";
import { cn } from "@/lib/utils/cn";
import {
  useCreateCategoryMutation,
  useCreateSpeakerMutation,
  useGetAdminCategoriesQuery,
  useGetAdminSpeakersQuery,
  useGetOverviewQuery,
  useMergeSpeakersMutation,
  useRemoveCategoryMutation,
  useReorderCategoriesMutation,
  useUpdateCategoryMutation,
  useUpdateSpeakerMutation,
} from "../../api/adminApi";
import { IMAGE_ACCEPT, squareThumbnail } from "../../lib/files";
import { initials, plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminCategory, AdminSpeaker } from "../../types";
import { Card, CardHeader } from "../ui/Card";
import Dialog from "../ui/Dialog";
import { describedBy, Field, Input, Select, TextArea } from "../ui/fields";
import PageHeader from "../ui/PageHeader";
import { adminErrorMessage, ErrorPanel, FormError, RowSkeletons } from "../ui/states";
import { dangerButton, dangerSolidButton, iconButton, primaryButton, secondaryButton, smallButton } from "../ui/styles";

// How sermons are grouped (the app's chips, in this order) and who preached them.
export default function LibraryScreen() {
  return (
    <>
      <PageHeader
        title="Categories & speakers"
        subtitle="How sermons are grouped and who preached them. The order here is the order of the chips in the app."
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <CategoriesCard />
        <SpeakersCard />
      </div>
    </>
  );
}

// ---- Categories ----

function CategoriesCard() {
  const { data: categories, isLoading, error, refetch } = useGetAdminCategoriesQuery();
  const { data: overview } = useGetOverviewQuery();
  const [reorder] = useReorderCategoriesMutation();
  const [editing, setEditing] = useState<AdminCategory | "new" | null>(null);

  const move = (index: number, step: -1 | 1) => {
    if (!categories) return;
    const ids = categories.map((c) => c.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    reorder(ids)
      .unwrap()
      .catch((failure) => toast.error(adminErrorMessage(failure, "Couldn't save the new order.")));
  };

  const uncategorised = overview?.attention.noCategory.count ?? 0;

  return (
    <Card aria-labelledby="cat-title">
      <CardHeader
        title="Categories"
        titleId="cat-title"
        subtitle={
          categories && (
            <>
              {plural(categories.length, "category", "categories")}
              {uncategorised > 0 && (
                <>
                  {" · "}
                  <Link href={ADMIN_ROUTES.sermonsWith({ status: "missing", missing: "category" })} className="text-error-600 underline underline-offset-4">
                    {plural(uncategorised, "sermon")} {uncategorised === 1 ? "has" : "have"} none
                  </Link>
                </>
              )}
            </>
          )
        }
        aside={
          <button type="button" className={smallButton} onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden />
            New category
          </button>
        }
      />
      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} className="m-5" />
      ) : isLoading || !categories ? (
        <RowSkeletons rows={6} />
      ) : (
        <ol>
          {categories.map((category, index) => (
            <li key={category.id} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 sm:px-6">
              <div className="flex flex-col">
                <button type="button" className={cn(iconButton, "size-7")} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${category.name} up`}>
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className={cn(iconButton, "size-7")}
                  disabled={index === categories.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`Move ${category.name} down`}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
              </div>
              <span className="w-6 text-sm tabular-nums text-muted">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-foreground">{category.name}</p>
                <p className="text-sm text-muted">{plural(category.sermonCount, "sermon")}</p>
              </div>
              <button type="button" className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-brand-500" onClick={() => setEditing(category)}>
                Edit<span className="sr-only"> {category.name}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {editing && categories && (
        <CategoryDialog key={editing === "new" ? "new" : editing.id} category={editing === "new" ? undefined : editing} categories={categories} onClose={() => setEditing(null)} />
      )}
    </Card>
  );
}

function CategoryDialog({ category, categories, onClose }: { category?: AdminCategory; categories: AdminCategory[]; onClose: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const others = categories.filter((c) => c.id !== category?.id);
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? "");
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
      if (category) await update({ id: category.id, input }).unwrap();
      else await create(input).unwrap();
      toast.success(category ? "Category saved" : `Added “${input.name}”`);
      onClose();
    } catch (failure) {
      fail(failure);
    }
  };

  const confirmRemove = async () => {
    if (!category) return;
    setFormError(null);
    try {
      await remove({ id: category.id, moveTo: category.sermonCount > 0 ? moveTo : undefined }).unwrap();
      toast.success(`Removed “${category.name}”`);
      onClose();
    } catch (failure) {
      fail(failure);
    }
  };

  if (removing && category) {
    const target = others.find((c) => c.id === moveTo);
    return (
      <Dialog
        open
        onOpenChange={(open) => !open && onClose()}
        title={`Remove “${category.name}”?`}
        description={
          category.sermonCount > 0
            ? `${plural(category.sermonCount, "sermon")} ${category.sermonCount === 1 ? "is" : "are"} in this category. Choose where ${category.sermonCount === 1 ? "it goes" : "they go"} first, so nothing disappears from the chips.`
            : "No sermons are in this category, so nothing else changes."
        }
        footer={
          <>
            <button type="button" className={secondaryButton} onClick={() => setRemoving(false)}>
              Cancel
            </button>
            <button type="button" className={dangerSolidButton} disabled={deleting || (category.sermonCount > 0 && !target)} onClick={() => void confirmRemove()}>
              {deleting ? "Removing…" : category.sermonCount > 0 ? "Move and remove" : "Remove category"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          {formError && <FormError>{formError}</FormError>}
          {category.sermonCount > 0 && (
            <Field id="move-to" label="Move its sermons to">
              <Select id="move-to" value={moveTo} onChange={(event) => setMoveTo(event.target.value)}>
                {others.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={category ? `Edit “${category.name}”` : "New category"}
      description={category ? `${plural(category.sermonCount, "sermon")} · its address in the app stays /sermons?category=${category.slug}` : "It's added at the end of the chips. Move it up from the list."}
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

// ---- Speakers ----

function SpeakersCard() {
  const { data: speakers, isLoading, error, refetch } = useGetAdminSpeakersQuery();
  const [editing, setEditing] = useState<AdminSpeaker | "new" | null>(null);
  const [merging, setMerging] = useState(false);

  return (
    <Card aria-labelledby="spk-title">
      <CardHeader
        title="Speakers"
        titleId="spk-title"
        subtitle={speakers && plural(speakers.length, "speaker")}
        aside={
          <div className="flex gap-2">
            <button type="button" className={smallButton} disabled={!speakers || speakers.length < 2} onClick={() => setMerging(true)}>
              Merge
            </button>
            <button type="button" className={smallButton} onClick={() => setEditing("new")}>
              <Plus className="size-4" aria-hidden />
              Add
            </button>
          </div>
        }
      />
      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} className="m-5" />
      ) : isLoading || !speakers ? (
        <RowSkeletons rows={3} />
      ) : (
        <ul>
          {speakers.map((speaker) => (
            <li key={speaker.id} className="flex items-center gap-3.5 border-b border-border px-4 py-3.5 last:border-b-0 sm:px-6">
              {speaker.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a data URL or the API's storage
                <img src={speaker.imageUrl} alt="" className="size-11 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-semibold text-gray-600">
                  {initials(speaker.name)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-foreground">{speaker.name}</p>
                <p className="text-sm text-muted">
                  {plural(speaker.sermonCount, "sermon")}
                  {!speaker.imageUrl && " · no photo"}
                </p>
              </div>
              <button type="button" className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-brand-500" onClick={() => setEditing(speaker)}>
                Edit<span className="sr-only"> {speaker.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <SpeakerDialog key={editing === "new" ? "new" : editing.id} speaker={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {merging && speakers && <MergeDialog speakers={speakers} onClose={() => setMerging(false)} />}
    </Card>
  );
}

function SpeakerDialog({ speaker, onClose }: { speaker?: AdminSpeaker; onClose: () => void }) {
  const photoId = useId();
  const [name, setName] = useState(speaker?.name ?? "");
  const [bio, setBio] = useState(speaker?.bio ?? "");
  const [imageUrl, setImageUrl] = useState<string | null>(speaker?.imageUrl ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [create, { isLoading: creating }] = useCreateSpeakerMutation();
  const [update, { isLoading: updating }] = useUpdateSpeakerMutation();

  const save = async () => {
    setErrors({});
    setFormError(null);
    if (!name.trim()) return setErrors({ name: "Give the speaker's name." });
    try {
      if (speaker) await update({ id: speaker.id, input: { name: name.trim(), bio: bio.trim(), imageUrl } }).unwrap();
      else {
        const created = await create({ name: name.trim(), bio: bio.trim() }).unwrap();
        if (imageUrl) await update({ id: created.id, input: { name: created.name, bio: created.bio, imageUrl } }).unwrap();
      }
      toast.success(speaker ? "Speaker saved" : `Added ${name.trim()}`);
      onClose();
    } catch (failure) {
      const { details } = toApiError(failure);
      if (details) setErrors(Object.fromEntries(Object.entries(details).map(([field, messages]) => [field, `This ${messages[0]}.`])));
      setFormError(adminErrorMessage(failure));
    }
  };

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
      </div>
    </Dialog>
  );
}

function MergeDialog({ speakers, onClose }: { speakers: AdminSpeaker[]; onClose: () => void }) {
  const [fromId, setFromId] = useState(speakers.at(-1)?.id ?? "");
  const [intoId, setIntoId] = useState(speakers[0]?.id ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [merge, { isLoading }] = useMergeSpeakersMutation();
  const from = speakers.find((s) => s.id === fromId);
  const into = speakers.find((s) => s.id === intoId);

  const run = async () => {
    setFormError(null);
    try {
      await merge({ fromId, intoId }).unwrap();
      toast.success(`Merged ${from?.name} into ${into?.name}`);
      onClose();
    } catch (failure) {
      setFormError(adminErrorMessage(failure));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Merge speakers"
      description="For one person entered twice. The duplicate's sermons move to the speaker you keep, then the duplicate is removed."
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primaryButton} disabled={isLoading || !from || !into || fromId === intoId} onClick={() => void run()}>
            {isLoading ? "Merging…" : "Merge"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        {formError && <FormError>{formError}</FormError>}
        <Field id="merge-from" label="Duplicate to remove">
          <Select id="merge-from" value={fromId} onChange={(event) => setFromId(event.target.value)}>
            {speakers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({plural(s.sermonCount, "sermon")})
              </option>
            ))}
          </Select>
        </Field>
        <Field id="merge-into" label="Speaker to keep">
          <Select id="merge-into" value={intoId} onChange={(event) => setIntoId(event.target.value)}>
            {speakers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({plural(s.sermonCount, "sermon")})
              </option>
            ))}
          </Select>
        </Field>
        {fromId === intoId ? (
          <p className="text-sm text-error-600">Choose two different speakers.</p>
        ) : (
          from &&
          into && (
            <p className="text-sm text-muted">
              {plural(from.sermonCount, "sermon")} will move from {from.name} to {into.name}.
            </p>
          )
        )}
      </div>
    </Dialog>
  );
}
