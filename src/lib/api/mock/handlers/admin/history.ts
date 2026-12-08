import { ok, type MockRoute } from "../../http";
import { adminContext, catalogueUnavailable } from "./context";

const HISTORY_PAGE = 200;

export const adminHistoryRoutes: MockRoute[] = [
  {
    // What admins changed, newest first.
    method: "GET",
    path: "/admin/history",
    admin: true,
    async handle(_request, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      return ok({ data: ctx.state.history.slice(0, HISTORY_PAGE) });
    },
  },
];
