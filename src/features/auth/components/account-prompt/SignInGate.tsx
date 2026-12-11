"use client";

import { usePathname } from "next/navigation";
import AccountPromptContent from "./AccountPromptContent";
import type { PromptKind } from "./promptCopy";

// What an account-only screen (Library, Settings, a sermon report) shows a guest: the same prompt as the sheet,
// inline. returnTo defaults to this page's path; pass it when the query string matters (/report?sermon=…).
export default function SignInGate({ kind, returnTo }: { kind: Extract<PromptKind, "library" | "account" | "report">; returnTo?: string }) {
  const pathname = usePathname();
  return (
    <div className="rounded-3xl border border-border bg-surface px-5 py-10 sm:px-10">
      <AccountPromptContent kind={kind} returnTo={returnTo ?? pathname} className="mx-auto max-w-sm" />
    </div>
  );
}
