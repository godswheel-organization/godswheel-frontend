import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type { BibleVersionId } from "../lib/versions";
import type { BibleChapter } from "../types";

// The in-app Bible's text: static files served with the app (public/bible-data, built by scripts/build-bible.mjs),
// not the GodsWheel API. Scripture never changes, so a chapter is kept for the whole session once read, and the
// service worker keeps chapters for offline reading.
export const BIBLE_DATA_PATH = "/bible-data";

export const bibleApi = createApi({
  reducerPath: "bibleApi",
  baseQuery: fetchBaseQuery({ baseUrl: BIBLE_DATA_PATH }),
  keepUnusedDataFor: 60 * 60,
  endpoints: (builder) => ({
    getChapter: builder.query<BibleChapter, { version: BibleVersionId; book: string; chapter: number }>({
      query: ({ version, book, chapter }) => `/${version}/${book}/${chapter}.json`,
    }),
  }),
});

export const { useGetChapterQuery } = bibleApi;
