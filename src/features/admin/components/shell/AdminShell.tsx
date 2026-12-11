"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as RadixDialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { useHydrated } from "@/shared/hooks/useHydrated";
import Loader from "@/shared/ui/loaders/Loader";
import { useGetAdminSessionQuery } from "../../api/adminApi";
import { syncAdminHint } from "../../lib/adminSession";
import { ADMIN_ROUTES } from "../../lib/routes";
import BulkUploadProvider from "../sermons/BulkUploadProvider";
import { ErrorPanel } from "../ui/states";
import { iconButton } from "../ui/styles";
import AdminBrand from "./AdminBrand";
import AdminSidebar from "./AdminSidebar";

// Every signed-in admin page: the sidebar (a menu drawer on phones) beside the page. Only a signed-in admin gets
// past it; anyone else is sent to sign in and brought back afterwards. The real protection is the API, which checks
// the admin's token on every call.
export default function AdminShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const router = useRouter();
  const pathname = usePathname();
  const { data: admin, isLoading, isError, error, refetch } = useGetAdminSessionQuery(undefined, { skip: !hydrated });
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!hydrated || isLoading || isError) return;
    if (admin === null) router.replace(`${ADMIN_ROUTES.signIn}?redirectTo=${encodeURIComponent(pathname)}`);
    else if (admin) syncAdminHint();
  }, [admin, hydrated, isError, isLoading, pathname, router]);

  if (isError) {
    return (
      <div className="mx-auto max-w-lg p-6 pt-24">
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader label="Checking your admin session" />
      </div>
    );
  }

  // The bulk upload sits above the pages, so a minimized batch keeps uploading from page to page.
  return (
    <BulkUploadProvider>
      <div className="min-h-dvh md:flex">
        {/* Phones and small tablets: a top bar with the menu. */}
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-white/95 px-4 py-3 backdrop-blur md:hidden">
          <AdminBrand />
          <RadixDialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <RadixDialog.Trigger aria-label="Open menu" className={iconButton}>
              <Menu className="size-5" aria-hidden />
            </RadixDialog.Trigger>
            <RadixDialog.Portal>
              <RadixDialog.Overlay className="fixed inset-0 z-50 bg-gray-900/40 motion-safe:data-[state=open]:animate-fade-in" />
              <RadixDialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] overflow-y-auto bg-white shadow-theme-xl focus:outline-none motion-safe:data-[state=open]:animate-drawer-in"
              >
                <RadixDialog.Title className="sr-only">Admin menu</RadixDialog.Title>
                <RadixDialog.Close aria-label="Close menu" className={`${iconButton} absolute right-3 top-6`}>
                  <X className="size-5" aria-hidden />
                </RadixDialog.Close>
                <AdminSidebar admin={admin} onNavigate={() => setMenuOpen(false)} />
              </RadixDialog.Content>
            </RadixDialog.Portal>
          </RadixDialog.Root>
        </header>

        {/* From md up: a fixed sidebar. */}
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-border bg-white md:block lg:w-[17rem]">
          <AdminSidebar admin={admin} />
        </aside>

        <main id="main" className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-6 md:px-8 md:pt-10 lg:px-12">
          <div className="mx-auto flex max-w-[86rem] flex-col gap-6 sm:gap-8">{children}</div>
        </main>
      </div>
    </BulkUploadProvider>
  );
}
