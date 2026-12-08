import { fail, field, invalid, noContent, ok, type MockRoute } from "../../http";
import { adminContext, catalogueUnavailable } from "./context";
import { ids, logAction, saveAdminState, slugify, textField, type AdminState } from "./state";

// Categories (the app's chips, in this order) and speakers.

const NAME_MAX = 60;
const ABOUT_MAX = 400;

const countIn = (state: AdminState, categoryId: string) => state.sermons.filter((s) => s.categoryIds.includes(categoryId)).length;
const countBy = (state: AdminState, speakerId: string) => state.sermons.filter((s) => s.speakerId === speakerId).length;

const categoriesOf = (state: AdminState) => state.categories.map((category) => ({ ...category, sermonCount: countIn(state, category.id) }));
const speakersOf = (state: AdminState) => state.speakers.map((speaker) => ({ ...speaker, sermonCount: countBy(state, speaker.id) }));

// Name (required, unique, case ignored) and a description or bio.
function readNamed(body: unknown, taken: { id: string; name: string }[], aboutField: string, selfId?: string) {
  const details: Record<string, string[]> = {};
  const name = textField(body, "name");
  const about = textField(body, aboutField);
  if (!name) details.name = ["can't be blank"];
  else if (name.length > NAME_MAX) details.name = [`should be at most ${NAME_MAX} character(s)`];
  else if (taken.some((other) => other.id !== selfId && other.name.toLowerCase() === name.toLowerCase())) details.name = ["is already used"];
  if (about.length > ABOUT_MAX) details[aboutField] = [`should be at most ${ABOUT_MAX} character(s)`];
  return Object.keys(details).length ? { error: invalid(details) } : { name, about };
}

export const adminLibraryRoutes: MockRoute[] = [
  {
    method: "GET",
    path: "/admin/categories",
    admin: true,
    async handle(_request, context) {
      const ctx = await adminContext(context);
      return ctx ? ok({ data: categoriesOf(ctx.state) }) : catalogueUnavailable();
    },
  },
  {
    // { ids }: every category, in the new order.
    method: "PUT",
    path: "/admin/categories/order",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const order = ids(field(body, "ids"));
      const sameSet = order.length === state.categories.length && state.categories.every((c) => order.includes(c.id));
      if (!sameSet) return fail(400, "bad_request", "Send every category once.");
      state.categories = order.map((id) => state.categories.find((c) => c.id === id)!);
      logAction(state, context, adminName, "Reordered categories", "Categories");
      await saveAdminState(context.store, state);
      return ok({ data: categoriesOf(state) });
    },
  },
  {
    method: "POST",
    path: "/admin/categories",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const input = readNamed(body, state.categories, "description");
      if ("error" in input) return input.error!;
      const category = { id: crypto.randomUUID(), name: input.name, slug: slugify(input.name), description: input.about };
      state.categories.push(category);
      logAction(state, context, adminName, "Added category", category.name);
      await saveAdminState(context.store, state);
      return ok({ data: { ...category, sermonCount: 0 } }, 201);
    },
  },
  {
    method: "PATCH",
    path: "/admin/categories/:id",
    admin: true,
    async handle({ params, body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const category = state.categories.find((c) => c.id === params.id);
      if (!category) return fail(404, "not_found");
      const input = readNamed(body, state.categories, "description", category.id);
      if ("error" in input) return input.error!;
      const renamed = input.name !== category.name;
      // The slug is the category's address in the app (?category=…), so it stays put when the name changes.
      Object.assign(category, { name: input.name, description: input.about });
      logAction(state, context, adminName, renamed ? "Renamed category" : "Edited category", category.name);
      await saveAdminState(context.store, state);
      return ok({ data: { ...category, sermonCount: countIn(state, category.id) } });
    },
  },
  {
    // ?move_to=<category id>: where its sermons go. Needed when it has any, so no sermon drops out of the chips.
    method: "DELETE",
    path: "/admin/categories/:id",
    admin: true,
    async handle({ params, query }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const category = state.categories.find((c) => c.id === params.id);
      if (!category) return fail(404, "not_found");
      const inIt = state.sermons.filter((s) => s.categoryIds.includes(category.id));
      const target = state.categories.find((c) => c.id === query.get("move_to") && c.id !== category.id);
      if (inIt.length > 0 && !target) return fail(409, "category_in_use", "Choose where this category's sermons go first.");
      for (const sermon of inIt) {
        sermon.categoryIds = [...new Set(sermon.categoryIds.map((id) => (id === category.id ? target!.id : id)))];
      }
      state.categories = state.categories.filter((c) => c.id !== category.id);
      logAction(state, context, adminName, "Removed category", category.name, target ? `${inIt.length} moved to ${target.name}` : undefined);
      await saveAdminState(context.store, state);
      return noContent();
    },
  },
  {
    method: "GET",
    path: "/admin/speakers",
    admin: true,
    async handle(_request, context) {
      const ctx = await adminContext(context);
      return ctx ? ok({ data: speakersOf(ctx.state) }) : catalogueUnavailable();
    },
  },
  {
    // { fromId, intoId }: the duplicate's sermons move to the speaker kept, then the duplicate goes.
    method: "POST",
    path: "/admin/speakers/merge",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const from = state.speakers.find((s) => s.id === textField(body, "fromId"));
      const into = state.speakers.find((s) => s.id === textField(body, "intoId"));
      if (!from || !into || from.id === into.id) return fail(400, "bad_request", "Choose two different speakers.");
      const moved = state.sermons.filter((s) => s.speakerId === from.id);
      for (const sermon of moved) sermon.speakerId = into.id;
      if (!into.bio && from.bio) into.bio = from.bio;
      if (!into.imageUrl && from.imageUrl) into.imageUrl = from.imageUrl;
      state.speakers = state.speakers.filter((s) => s.id !== from.id);
      logAction(state, context, adminName, "Merged speakers", `${from.name} into ${into.name}`, `${moved.length} sermon${moved.length === 1 ? "" : "s"} moved`);
      await saveAdminState(context.store, state);
      return ok({ data: { ...into, sermonCount: countBy(state, into.id) } });
    },
  },
  {
    method: "POST",
    path: "/admin/speakers",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const input = readNamed(body, state.speakers, "bio");
      if ("error" in input) return input.error!;
      const speaker = { id: crypto.randomUUID(), name: input.name, bio: input.about, imageUrl: null };
      state.speakers.push(speaker);
      logAction(state, context, adminName, "Added speaker", speaker.name);
      await saveAdminState(context.store, state);
      return ok({ data: { ...speaker, sermonCount: 0 } }, 201);
    },
  },
  {
    // { name, bio, imageUrl? }: imageUrl null removes the photo.
    method: "PATCH",
    path: "/admin/speakers/:id",
    admin: true,
    async handle({ params, body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const speaker = state.speakers.find((s) => s.id === params.id);
      if (!speaker) return fail(404, "not_found");
      const input = readNamed(body, state.speakers, "bio", speaker.id);
      if ("error" in input) return input.error!;
      const image = field(body, "imageUrl");
      Object.assign(speaker, {
        name: input.name,
        bio: input.about,
        ...(image === null ? { imageUrl: null } : typeof image === "string" && /^(https:|data:image\/)/.test(image) ? { imageUrl: image } : {}),
      });
      logAction(state, context, adminName, "Edited speaker", speaker.name);
      await saveAdminState(context.store, state);
      return ok({ data: { ...speaker, sermonCount: countBy(state, speaker.id) } });
    },
  },
];
