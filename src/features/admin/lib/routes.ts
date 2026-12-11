// Every admin URL, so links never drift from the route folders under src/app/(admin)/admin.
export const ADMIN_ROUTES = {
  dashboard: "/admin",
  signIn: "/admin/sign-in",
  sermons: "/admin/sermons",
  // Opens the list with a status tab chosen, e.g. "missing".
  sermonsWith: (params: Record<string, string>) => `/admin/sermons?${new URLSearchParams(params)}`,
  newSermon: "/admin/sermons/new",
  // A sermon's admin page, and its editor.
  sermon: (id: string) => `/admin/sermons/${encodeURIComponent(id)}`,
  editSermon: (id: string) => `/admin/sermons/${encodeURIComponent(id)}/edit`,
  library: "/admin/library",
  curation: "/admin/curation",
  users: "/admin/users",
  reports: "/admin/reports",
  // The reports list narrowed (?sermon=), on a tab (?status=), or with one open (?report=).
  reportsWith: (params: Record<string, string>) => `/admin/reports?${new URLSearchParams(params)}`,
  history: "/admin/history",
} as const;

export const ADMIN_PREFIX = "/admin";
