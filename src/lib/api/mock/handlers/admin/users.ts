import type { Listener, ListenerAction, ListenerStatus } from "@/features/admin/types";
import { fail, ok, type MockContext, type MockRoute } from "../../http";
import { records, type StoredUser } from "../../records";
import { adminContext, catalogueUnavailable } from "./context";
import { logAction, saveAdminState, textField, type AdminState } from "./state";

// Listener accounts, for helping people with sign-in trouble. Admins see account details and counts only, never
// what a listener wrote (notes) or listened to.

const fullName = (user: StoredUser) => `${user.firstName} ${user.lastName}`.trim();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// Cheap to work out for every account, so filtering and counting never read anyone's history.
function statusOf(state: AdminState, user: StoredUser): ListenerStatus {
  return state.listeners[user.id]?.deactivated ? "deactivated" : user.emailVerified === false ? "unverified" : "verified";
}

async function toListener(context: MockContext, state: AdminState, user: StoredUser): Promise<Listener> {
  const meta = state.listeners[user.id] ?? {};
  const history = await records(context.store).history.list(user.id);
  const lastPlayed = history.map((entry) => entry.playedAt).sort().at(-1) ?? null;
  const lastActiveAt = meta.lastActiveAt !== undefined ? meta.lastActiveAt : lastPlayed;
  return {
    id: user.id,
    fullName: fullName(user),
    email: user.email,
    status: statusOf(state, user),
    joinedAt: user.createdAt,
    lastActiveAt,
    savedCount: (await records(context.store).saved.list(user.id)).length,
    deviceCount: meta.devices ?? (lastActiveAt ? 1 : 0),
  };
}

const ACTIONS: Record<ListenerAction, string> = {
  resend_verification: "Resent verification email",
  sign_out_everywhere: "Signed out on all devices",
  deactivate: "Deactivated account",
  reactivate: "Reactivated account",
};

export const adminUserRoutes: MockRoute[] = [
  {
    // ?q= (name or email) &status=all|verified|unverified|deactivated &page= &limit= (default 20, at most 100).
    // Newest accounts first. counts are per status, ignoring the search.
    method: "GET",
    path: "/admin/users",
    admin: true,
    async handle({ query }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const words = (query.get("q") ?? "").trim().toLowerCase();
      const status = query.get("status") ?? "all";
      const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(query.get("limit")) || DEFAULT_PAGE_SIZE));
      const users = (await records(context.store).users.all()).map((user) => ({ user, status: statusOf(ctx.state, user) }));
      const counts = Object.fromEntries(
        ["all", "verified", "unverified", "deactivated"].map((s) => [s, users.filter((u) => s === "all" || u.status === s).length])
      );
      const matching = users
        .filter((u) => (status === "all" || u.status === status) && (!words || `${fullName(u.user)} ${u.user.email}`.toLowerCase().includes(words)))
        .sort((a, b) => b.user.createdAt.localeCompare(a.user.createdAt));
      const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
      const page = Math.min(totalPages, Math.max(1, Number(query.get("page")) || 1));
      // Only the page shown gets the costlier details (saved count, last active).
      const data = await Promise.all(matching.slice((page - 1) * pageSize, page * pageSize).map(({ user }) => toListener(context, ctx.state, user)));
      return ok({ data, meta: { page, pageSize, total: matching.length, totalPages, counts } });
    },
  },
  {
    // { action }: resend_verification | sign_out_everywhere | deactivate | reactivate.
    method: "POST",
    path: "/admin/users/:id/actions",
    admin: true,
    async handle({ params, body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const user = (await records(context.store).users.all()).find((u) => u.id === params.id);
      if (!user) return fail(404, "not_found");
      const action = textField(body, "action") as ListenerAction;
      if (!(action in ACTIONS)) return fail(400, "bad_request", "Unknown action.");
      const meta = (state.listeners[user.id] ??= {});

      if (action === "resend_verification" && user.emailVerified !== false) return fail(409, "already_verified", "This email is already verified.");
      if (action === "sign_out_everywhere") meta.devices = 0;
      if (action === "deactivate") Object.assign(meta, { deactivated: true, devices: 0 });
      if (action === "reactivate") meta.deactivated = false;

      logAction(state, context, adminName, ACTIONS[action], fullName(user));
      await saveAdminState(context.store, state);
      return ok({ data: await toListener(context, state, user) });
    },
  },
];
