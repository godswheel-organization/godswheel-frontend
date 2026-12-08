import type { Metadata } from "next";
import UsersScreen from "@/features/admin/components/users/UsersScreen";

export const metadata: Metadata = { title: "Users" };

export default function Page() {
  return <UsersScreen />;
}
