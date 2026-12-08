import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, Lora } from "next/font/google";
import AdminProviders from "@/features/admin/components/AdminProviders";
import "../globals.css";
import "../admin-theme.css";

// The admin side's own root layout (the listener app has (site)/layout.tsx). Separate, so none of the listener
// app's launch splash, install prompts, service worker, player or navigation load here. Moving between the two is
// a full page load.

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
// The verse of the day's quote keeps the app's serif.
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: { default: "GodsWheel Admin", template: "%s · GodsWheel Admin" },
  // Never in search results, whatever the deployment.
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = {
  themeColor: "#f9fafb",
  colorScheme: "light",
};

// Nonce-based CSP (src/proxy.ts) needs dynamic rendering, as in the listener app.
export const dynamic = "force-dynamic";

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`admin-theme ${inter.variable} ${lora.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full bg-background text-foreground" suppressHydrationWarning>
        <AdminProviders>{children}</AdminProviders>
      </body>
    </html>
  );
}
