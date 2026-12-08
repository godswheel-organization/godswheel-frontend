import type { Metadata } from "next";
import { Suspense } from "react";
import AdminSignIn from "@/features/admin/components/sign-in/AdminSignIn";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <Suspense>
      <AdminSignIn />
    </Suspense>
  );
}
