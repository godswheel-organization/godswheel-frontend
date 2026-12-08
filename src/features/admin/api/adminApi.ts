import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import { API_BASE_URL } from "@/lib/api/auth/apiBase";
import { env } from "@/lib/env";
import { clearAdminSession, getAdminAccessToken, saveAdminSession } from "../lib/adminSession";
import type {
  AdminCategory,
  AdminLoginResult,
  AdminOverview,
  AdminSermon,
  AdminSermonInput,
  AdminSermonPage,
  AdminSermonQuery,
  AdminSignInRequest,
  AdminSpeaker,
  AdminUser,
  BulkSermonAction,
  CategoryInput,
  Curation,
  HistoryEntry,
  Listener,
  ListenerPage,
  ListenerAction,
  ListenerStatus,
  ReportGroup,
  ReportStatus,
  SermonStatusFilter,
  SpeakerInput,
} from "../types";

type AdminBaseQuery = BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError>;

// The admin side's own requests, sent with the admin's token rather than a listener's.
const httpAdminQuery: AdminBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers) => {
    const token = getAdminAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

// TODO(backend): no admin endpoint is live yet, so with the mock on (NEXT_PUBLIC_USE_MOCK_API) every one is answered
// in the browser (src/lib/api/mock/handlers/admin), starting from the live API's catalogue. With it off they go to
// the API, which will answer 404 until it has them.
const mockAdminQuery: AdminBaseQuery = async (args, api, extraOptions) =>
  (await import("@/lib/api/mock/mockBaseQuery")).mockBaseQuery(args, api, extraOptions);

const rawAdminQuery = env.NEXT_PUBLIC_USE_MOCK_API ? mockAdminQuery : httpAdminQuery;

// A 401 means the admin session is over (signed out elsewhere, or revoked): forget it here, so AdminGuard sends the
// admin to sign in.
const adminBaseQuery: AdminBaseQuery = async (args, api, extraOptions) => {
  const result = await rawAdminQuery(args, api, extraOptions);
  const url = typeof args === "string" ? args : args.url;
  if (result.error?.status === 401 && url !== "/admin/auth/login") {
    clearAdminSession();
    // The session check re-runs and, with no session left, answers null. (It's the check itself: nothing to re-run.)
    if (url !== "/admin/auth/me") api.dispatch(adminApi.util.invalidateTags(["Session"]));
  }
  return result;
};

const TAGS = ["Session", "Sermons", "Library", "Curation", "Users", "Reports", "History"] as const;

interface Paged<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number; counts: Record<SermonStatusFilter, number> };
}

// Everything an admin change could alter, refreshed after each one (the dashboard counts and History included).
const CHANGED = ["Sermons", "Library", "History"] as const;

export const adminApi = createApi({
  reducerPath: "adminApi",
  baseQuery: adminBaseQuery,
  tagTypes: TAGS,
  endpoints: (builder) => ({
    // ---- Session ----
    adminSignIn: builder.mutation<AdminUser, AdminSignInRequest>({
      query: (body) => ({ url: "/admin/auth/login", method: "POST", body }),
      transformResponse: ({ data }: { data: AdminLoginResult }) => {
        saveAdminSession(data.accessToken, data.admin);
        return data.admin;
      },
      invalidatesTags: ["Session"],
    }),
    // Who's signed in, or null with no saved session (no call made).
    getAdminSession: builder.query<AdminUser | null, void>({
      async queryFn(_arg, _api, _extraOptions, fetch) {
        if (!getAdminAccessToken()) return { data: null };
        const result = await fetch("/admin/auth/me");
        if (result.error?.status === 401) return { data: null };
        if (result.error) return { error: result.error };
        return { data: (result.data as { data: AdminUser }).data };
      },
      providesTags: ["Session"],
    }),
    adminSignOut: builder.mutation<null, void>({
      async queryFn(_arg, api, _extraOptions, fetch) {
        // Signing out always works here, even if the API can't be reached.
        await fetch({ url: "/admin/auth/logout", method: "POST" });
        clearAdminSession();
        // The rest of the cache is emptied by the caller once it has left the admin pages (resetApiState).
        api.dispatch(adminApi.util.upsertQueryData("getAdminSession", undefined, null));
        return { data: null };
      },
    }),

    // ---- Dashboard ----
    getOverview: builder.query<AdminOverview, void>({
      query: () => "/admin/overview",
      transformResponse: ({ data }: { data: AdminOverview }) => data,
      providesTags: ["Sermons", "Library", "Reports"],
    }),

    // ---- Sermons ----
    getAdminSermons: builder.query<AdminSermonPage, AdminSermonQuery & { pageSize?: number }>({
      query: ({ status = "all", missing, q, speakerId, categoryId, page = 1, pageSize }) => ({
        url: "/admin/sermons",
        params: {
          status,
          page,
          ...(status === "missing" && missing && { missing }),
          ...(q?.trim() && { q: q.trim() }),
          ...(speakerId && { speaker_id: speakerId }),
          ...(categoryId && { category_id: categoryId }),
          ...(pageSize && { limit: pageSize }),
        },
      }),
      transformResponse: ({ data, meta }: Paged<AdminSermon>): AdminSermonPage => ({ items: data, ...meta }),
      providesTags: ["Sermons"],
    }),
    getAdminSermon: builder.query<AdminSermon, string>({
      query: (id) => `/admin/sermons/${encodeURIComponent(id)}`,
      transformResponse: ({ data }: { data: AdminSermon }) => data,
      providesTags: ["Sermons"],
    }),
    createSermon: builder.mutation<AdminSermon, AdminSermonInput>({
      query: (body) => ({ url: "/admin/sermons", method: "POST", body }),
      transformResponse: ({ data }: { data: AdminSermon }) => data,
      invalidatesTags: [...CHANGED],
    }),
    updateSermon: builder.mutation<AdminSermon, { id: string; input: AdminSermonInput }>({
      query: ({ id, input }) => ({ url: `/admin/sermons/${encodeURIComponent(id)}`, method: "PATCH", body: input }),
      transformResponse: ({ data }: { data: AdminSermon }) => data,
      invalidatesTags: [...CHANGED, "Curation"],
    }),
    deleteSermon: builder.mutation<null, string>({
      query: (id) => ({ url: `/admin/sermons/${encodeURIComponent(id)}`, method: "DELETE" }),
      invalidatesTags: [...CHANGED, "Curation"],
    }),
    bulkUpdateSermons: builder.mutation<{ updated: number }, BulkSermonAction>({
      query: (body) => ({ url: "/admin/sermons/bulk", method: "POST", body }),
      transformResponse: ({ data }: { data: { updated: number } }) => data,
      invalidatesTags: [...CHANGED],
    }),

    // ---- Categories and speakers ----
    getAdminCategories: builder.query<AdminCategory[], void>({
      query: () => "/admin/categories",
      transformResponse: ({ data }: { data: AdminCategory[] }) => data,
      providesTags: ["Library"],
    }),
    createCategory: builder.mutation<AdminCategory, CategoryInput>({
      query: (body) => ({ url: "/admin/categories", method: "POST", body }),
      transformResponse: ({ data }: { data: AdminCategory }) => data,
      invalidatesTags: [...CHANGED],
    }),
    updateCategory: builder.mutation<AdminCategory, { id: string; input: CategoryInput }>({
      query: ({ id, input }) => ({ url: `/admin/categories/${encodeURIComponent(id)}`, method: "PATCH", body: input }),
      transformResponse: ({ data }: { data: AdminCategory }) => data,
      invalidatesTags: [...CHANGED],
    }),
    removeCategory: builder.mutation<null, { id: string; moveTo?: string }>({
      query: ({ id, moveTo }) => ({
        url: `/admin/categories/${encodeURIComponent(id)}`,
        method: "DELETE",
        params: moveTo ? { move_to: moveTo } : undefined,
      }),
      invalidatesTags: [...CHANGED],
    }),
    reorderCategories: builder.mutation<AdminCategory[], string[]>({
      query: (ids) => ({ url: "/admin/categories/order", method: "PUT", body: { ids } }),
      transformResponse: ({ data }: { data: AdminCategory[] }) => data,
      // Shows the new order at once; put back if the API refuses it.
      async onQueryStarted(ids, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          adminApi.util.updateQueryData("getAdminCategories", undefined, (categories) =>
            ids.map((id) => categories.find((category) => category.id === id)!).filter(Boolean)
          )
        );
        await queryFulfilled.catch(() => patch.undo());
      },
      invalidatesTags: ["History"],
    }),
    getAdminSpeakers: builder.query<AdminSpeaker[], void>({
      query: () => "/admin/speakers",
      transformResponse: ({ data }: { data: AdminSpeaker[] }) => data,
      providesTags: ["Library"],
    }),
    createSpeaker: builder.mutation<AdminSpeaker, SpeakerInput>({
      query: (body) => ({ url: "/admin/speakers", method: "POST", body }),
      transformResponse: ({ data }: { data: AdminSpeaker }) => data,
      invalidatesTags: [...CHANGED],
    }),
    updateSpeaker: builder.mutation<AdminSpeaker, { id: string; input: SpeakerInput & { imageUrl?: string | null } }>({
      query: ({ id, input }) => ({ url: `/admin/speakers/${encodeURIComponent(id)}`, method: "PATCH", body: input }),
      transformResponse: ({ data }: { data: AdminSpeaker }) => data,
      invalidatesTags: [...CHANGED],
    }),
    mergeSpeakers: builder.mutation<AdminSpeaker, { fromId: string; intoId: string }>({
      query: (body) => ({ url: "/admin/speakers/merge", method: "POST", body }),
      transformResponse: ({ data }: { data: AdminSpeaker }) => data,
      invalidatesTags: [...CHANGED],
    }),

    // ---- Home and curation ----
    getCuration: builder.query<Curation, void>({
      query: () => "/admin/curation",
      transformResponse: ({ data }: { data: Curation }) => data,
      providesTags: ["Curation"],
    }),
    saveCuration: builder.mutation<Curation, Curation>({
      query: (body) => ({ url: "/admin/curation", method: "PUT", body }),
      transformResponse: ({ data }: { data: Curation }) => data,
      invalidatesTags: ["Curation", "History"],
    }),

    // ---- Users ----
    getListeners: builder.query<ListenerPage, { q?: string; status?: "all" | ListenerStatus; page?: number; pageSize?: number }>({
      query: ({ q, status = "all", page = 1, pageSize }) => ({
        url: "/admin/users",
        params: { status, page, ...(q?.trim() && { q: q.trim() }), ...(pageSize && { limit: pageSize }) },
      }),
      transformResponse: ({ data, meta }: { data: Listener[]; meta: Omit<ListenerPage, "items"> }): ListenerPage => ({ items: data, ...meta }),
      providesTags: ["Users"],
    }),
    listenerAction: builder.mutation<Listener, { id: string; action: ListenerAction }>({
      query: ({ id, action }) => ({ url: `/admin/users/${encodeURIComponent(id)}/actions`, method: "POST", body: { action } }),
      transformResponse: ({ data }: { data: Listener }) => data,
      invalidatesTags: ["Users", "History"],
    }),

    // ---- Reports ----
    getReports: builder.query<{ groups: ReportGroup[]; counts: Record<ReportStatus, number> }, ReportStatus>({
      query: (status) => ({ url: "/admin/reports", params: { status } }),
      transformResponse: ({ data, meta }: { data: ReportGroup[]; meta: { counts: Record<ReportStatus, number> } }) => ({
        groups: data,
        counts: meta.counts,
      }),
      providesTags: ["Reports"],
    }),
    setReportStatus: builder.mutation<{ updated: number }, { reportIds: string[]; status: ReportStatus }>({
      query: (body) => ({ url: "/admin/reports/status", method: "POST", body }),
      transformResponse: ({ data }: { data: { updated: number } }) => data,
      invalidatesTags: ["Reports", "History"],
    }),

    // ---- History ----
    getHistory: builder.query<HistoryEntry[], void>({
      query: () => "/admin/history",
      transformResponse: ({ data }: { data: HistoryEntry[] }) => data,
      providesTags: ["History"],
    }),
  }),
});

export const {
  useAdminSignInMutation,
  useGetAdminSessionQuery,
  useAdminSignOutMutation,
  useGetOverviewQuery,
  useGetAdminSermonsQuery,
  useGetAdminSermonQuery,
  useCreateSermonMutation,
  useUpdateSermonMutation,
  useDeleteSermonMutation,
  useBulkUpdateSermonsMutation,
  useGetAdminCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useRemoveCategoryMutation,
  useReorderCategoriesMutation,
  useGetAdminSpeakersQuery,
  useCreateSpeakerMutation,
  useUpdateSpeakerMutation,
  useMergeSpeakersMutation,
  useGetCurationQuery,
  useSaveCurationMutation,
  useGetListenersQuery,
  useListenerActionMutation,
  useGetReportsQuery,
  useSetReportStatusMutation,
  useGetHistoryQuery,
} = adminApi;
