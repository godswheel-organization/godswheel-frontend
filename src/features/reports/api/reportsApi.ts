import { createApi } from "@reduxjs/toolkit/query/react";
import { baseQuery } from "@/lib/api/baseQuery";
import { reportDescription } from "../lib/reasons";
import type { ReportRequest } from "../types";

// Reporting a sermon needs a session: the API answers 401 without one, 409 if this listener already reported the
// sermon, and 404 if it isn't published.
export const reportsApi = createApi({
  reducerPath: "reportsApi",
  baseQuery,
  endpoints: (builder) => ({
    submitReport: builder.mutation<null, ReportRequest>({
      query: ({ sermonId, reason, details }) => ({
        url: `/sermons/${encodeURIComponent(sermonId)}/reports`,
        method: "POST",
        body: { description: reportDescription(reason, details) },
      }),
      transformResponse: () => null,
    }),
  }),
});

export const { useSubmitReportMutation } = reportsApi;
