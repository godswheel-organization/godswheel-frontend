import type { Metadata } from "next";
import { Geist } from "next/font/google";
import MinimalHeader from "@/shared/layouts/MinimalHeader";
import Button from "@/shared/ui/button/Button";
import ErrorState from "@/shared/ui/error-state/ErrorState";
import "./globals.css";

// The 404 for any URL no route matches. The app has two root layouts (the listener app in (site), the admin side in
// (admin)), so there's no single layout to build it from: Next renders this whole document instead. It uses the
// listener app's look, since that's where stray links lead, and plain links rather than client buttons.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Page not found · GodsWheel",
  robots: { index: false, follow: false },
};

export default function GlobalNotFound() {
  return (
    <html lang="en" className={`dark ${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <MinimalHeader />
        <ErrorState title="404" message="We can't seem to find the page you are looking for!" action={<Button href="/">Go home</Button>} />
      </body>
    </html>
  );
}
