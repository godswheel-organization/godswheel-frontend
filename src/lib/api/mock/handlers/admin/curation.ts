import { parseReference } from "@/features/bible/lib/reference";
import { MAX_PICKS, type Curation, type DayVerse } from "@/features/admin/types";
import { field, invalid, ok, type MockRoute } from "../../http";
import { adminContext, catalogueUnavailable } from "./context";
import { ids, logAction, saveAdminState, textField } from "./state";

// What Home shows first: the lead sermon, the "For your listening" picks and the verse of the day.
// TODO(backend): the listener app's Home doesn't read this yet; it needs the real endpoint first.

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const adminCurationRoutes: MockRoute[] = [
  {
    method: "GET",
    path: "/admin/curation",
    admin: true,
    async handle(_request, context) {
      const ctx = await adminContext(context);
      return ctx ? ok({ data: ctx.state.curation }) : catalogueUnavailable();
    },
  },
  {
    method: "PUT",
    path: "/admin/curation",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const details: Record<string, string[]> = {};
      // Sermons now come from the live API, so one this copy doesn't know is taken as the picker offered it (published).
      const published = (id: string) => {
        const known = state.sermons.find((s) => s.id === id);
        return known ? known.status === "published" : id.length > 0;
      };

      const lead = field(body, "lead");
      const mode = textField(lead, "mode") === "pick" ? "pick" : "newest";
      const sermonId = mode === "pick" ? textField(lead, "sermonId") : "";
      const until = textField(lead, "until");
      if (mode === "pick" && !published(sermonId)) details.lead = ["should be a published sermon"];
      if (until && !DATE.test(until)) details.until = ["should be a date"];

      const picks = [...new Set(ids(field(body, "picks")))];
      if (picks.length > MAX_PICKS) details.picks = [`can have at most ${MAX_PICKS} sermons`];
      else if (picks.some((id) => !published(id))) details.picks = ["should all be published sermons"];

      const rawVerses = Array.isArray(field(body, "verses")) ? (field(body, "verses") as unknown[]) : [];
      const verses: DayVerse[] = [];
      for (const raw of rawVerses) {
        const date = textField(raw, "date");
        const reference = textField(raw, "reference");
        if (!DATE.test(date) || !parseReference(reference)) {
          details.verses = [`"${reference || "(blank)"}" isn't a Bible reference`];
          break;
        }
        verses.push({ date, reference });
      }
      if (Object.keys(details).length) return invalid(details);

      const next: Curation = {
        lead: { mode, sermonId: sermonId || null, until: mode === "pick" && until ? until : null },
        picks,
        // One verse a day, in date order.
        verses: [...new Map(verses.map((verse) => [verse.date, verse])).values()].sort((a, b) => a.date.localeCompare(b.date)),
      };
      state.curation = next;
      logAction(state, context, adminName, "Published Home changes", "Home and curation");
      await saveAdminState(context.store, state);
      return ok({ data: next });
    },
  },
];
