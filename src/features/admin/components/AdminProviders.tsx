"use client";

import { useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { Toaster } from "react-hot-toast";
import { makeAdminStore } from "../store/adminStore";

export default function AdminProviders({ children }: { children: ReactNode }) {
  const [store] = useState(makeAdminStore);
  return (
    <Provider store={store}>
      {children}
      <Toaster
        position="bottom-right"
        // Above the minimized bulk upload, when it's showing (BulkUploadTray sets this).
        containerStyle={{ bottom: "var(--admin-toast-bottom, 16px)" }}
        toastOptions={{
          duration: 3500,
          style: {
            background: "#101828",
            color: "#ffffff",
            borderRadius: "0.75rem",
            padding: "0.625rem 0.875rem",
            fontSize: "0.875rem",
            maxWidth: "min(24rem, calc(100vw - 2rem))",
          },
          success: { iconTheme: { primary: "#32d583", secondary: "#101828" } },
          error: { iconTheme: { primary: "#f97066", secondary: "#101828" } },
        }}
      />
    </Provider>
  );
}
