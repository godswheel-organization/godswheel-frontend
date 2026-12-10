import type { AdminUser } from "@/features/admin/types";
import { DEMO_ADMIN } from "../../demoAccount";
import { fail, field, noContent, ok, text, type MockRoute } from "../../http";
import { hashPassword } from "../../password";
import type { MockStore } from "../../store";

// Admin accounts and their sessions, apart from listeners' (an admin isn't a listener account with a flag here).
// TODO(backend): the real API decides how admins sign in; this mock only stands in for it.

interface StoredAdmin extends AdminUser {
  passwordHash: string;
}

interface StoredAdminToken {
  token: string;
  adminId: string;
  createdAt: string;
}

const ACCOUNTS_KEY = "admin:accounts";
const TOKENS_KEY = "admin:tokens";

async function accounts(store: MockStore): Promise<StoredAdmin[]> {
  const stored = await store.get<StoredAdmin[]>(ACCOUNTS_KEY);
  if (stored) return stored;
  const seeded: StoredAdmin[] = [
    { id: "admin_demo", fullName: DEMO_ADMIN.fullName, email: DEMO_ADMIN.email, role: "admin", passwordHash: hashPassword(DEMO_ADMIN.password) },
  ];
  await store.set(ACCOUNTS_KEY, seeded);
  return seeded;
}

const tokens = async (store: MockStore) => (await store.get<StoredAdminToken[]>(TOKENS_KEY)) ?? [];

const publicAdmin = ({ id, fullName, email, role }: StoredAdmin): AdminUser => ({ id, fullName, email, role });

// The admin a token belongs to, or null when it was never issued or has been revoked.
export async function resolveAdminId(store: MockStore, token: string): Promise<string | null> {
  return (await tokens(store)).find((entry) => entry.token === token)?.adminId ?? null;
}

// Gives an admin signed in through the real API a record here, so the mock's screens can name them. No password:
// they never sign in to the mock itself.
export async function linkLiveAdmin(store: MockStore, admin: AdminUser): Promise<string> {
  const stored = await accounts(store);
  if (!stored.some((candidate) => candidate.id === admin.id)) {
    await store.set(ACCOUNTS_KEY, [...stored, { ...admin, role: "admin", passwordHash: "" }]);
  }
  return admin.id;
}

export async function findAdmin(store: MockStore, adminId: string): Promise<AdminUser | null> {
  const admin = (await accounts(store)).find((candidate) => candidate.id === adminId);
  return admin ? publicAdmin(admin) : null;
}

export const adminAuthRoutes: MockRoute[] = [
  {
    method: "POST",
    path: "/admin/auth/login",
    async handle({ body }, { store, now }) {
      const email = text(field(body, "email")).toLowerCase();
      const password = typeof field(body, "password") === "string" ? (field(body, "password") as string) : "";
      const admin = (await accounts(store)).find((candidate) => candidate.email === email);
      // One answer for "no such admin" and "wrong password".
      if (!admin || admin.passwordHash !== hashPassword(password)) return fail(401, "invalid_credentials");
      const token = `admin_${crypto.randomUUID()}`;
      await store.set(TOKENS_KEY, [...(await tokens(store)), { token, adminId: admin.id, createdAt: now().toISOString() }]);
      return ok({ data: { admin: publicAdmin(admin), accessToken: token } });
    },
  },
  {
    method: "GET",
    path: "/admin/auth/me",
    admin: true,
    async handle(_request, { store, adminId }) {
      const admin = await findAdmin(store, adminId!);
      return admin ? ok({ data: admin }) : fail(401, "unauthenticated");
    },
  },
  {
    // Revokes this session's token only.
    method: "POST",
    path: "/admin/auth/logout",
    admin: true,
    async handle(_request, { store, adminToken }) {
      await store.set(TOKENS_KEY, (await tokens(store)).filter((entry) => entry.token !== adminToken));
      return noContent();
    },
  },
];
