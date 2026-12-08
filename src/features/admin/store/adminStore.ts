import { configureStore } from "@reduxjs/toolkit";
import { bibleApi } from "@/features/bible/api/bibleApi";
import { adminApi } from "../api/adminApi";

// The admin side's own store: none of the listener app's state (player, library, offline drafts) loads here.
// The Bible's text is shared, for the verse-of-the-day and passage previews.
export function makeAdminStore() {
  return configureStore({
    reducer: {
      [adminApi.reducerPath]: adminApi.reducer,
      [bibleApi.reducerPath]: bibleApi.reducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(adminApi.middleware, bibleApi.middleware),
  });
}

export type AdminStore = ReturnType<typeof makeAdminStore>;
