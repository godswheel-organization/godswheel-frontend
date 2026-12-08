"use client";

import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronsUpDown, ExternalLink, LogOut } from "lucide-react";
import { useAdminDispatch } from "../../store/hooks";
import { adminApi, useAdminSignOutMutation } from "../../api/adminApi";
import { initials } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminUser } from "../../types";

// The signed-in admin, at the foot of the sidebar. Opens a menu to visit the listener app or sign out.
export default function AccountMenu({ admin }: { admin: AdminUser }) {
  const router = useRouter();
  const dispatch = useAdminDispatch();
  const [signOut, { isLoading }] = useAdminSignOutMutation();

  const handleSignOut = async () => {
    await signOut();
    router.replace(ADMIN_ROUTES.signIn);
    // Forget everything the session loaded, once its pages are gone.
    setTimeout(() => dispatch(adminApi.util.resetApiState()), 0);
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex w-full items-center gap-3 rounded-[14px] border border-border bg-gray-50 p-3 text-left transition hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-brand-500">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-500 text-[0.8125rem] font-bold text-white" aria-hidden>
          {initials(admin.fullName) || "A"}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold text-foreground">{admin.fullName}</span>
          <span className="truncate text-xs text-muted">Admin · full access</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-gray-400" aria-hidden />
        <span className="sr-only">Account menu</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          align="start"
          sideOffset={8}
          className="z-50 w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-xl border border-border bg-white p-1.5 shadow-theme-lg"
        >
          <p className="truncate px-3 py-2 text-xs text-muted">{admin.email}</p>
          <DropdownMenu.Item asChild>
            <a href="/home" className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm text-foreground outline-none data-highlighted:bg-gray-100">
              <ExternalLink className="size-4 text-gray-500" aria-hidden />
              Open the listener app
            </a>
          </DropdownMenu.Item>
          <DropdownMenu.Item
            disabled={isLoading}
            onSelect={() => void handleSignOut()}
            className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm text-error-700 outline-none data-highlighted:bg-error-50"
          >
            <LogOut className="size-4" aria-hidden />
            {isLoading ? "Signing out…" : "Sign out"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
