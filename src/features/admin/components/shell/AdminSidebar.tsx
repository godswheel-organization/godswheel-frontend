"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import { useGetReportsQuery } from "../../api/adminApi";
import type { AdminUser } from "../../types";
import { ADMIN_ROUTES } from "../../lib/routes";
import AccountMenu from "./AccountMenu";
import AdminBrand from "./AdminBrand";
import { ADMIN_NAV, isAdminNavActive } from "./adminNav";

// The sidebar's contents: the brand, both sections of links, and the signed-in admin at the bottom.
// The same on the desktop's fixed sidebar and in the phone's menu drawer.
export default function AdminSidebar({ admin, onNavigate }: { admin: AdminUser; onNavigate?: () => void }) {
  const pathname = usePathname();
  // Reports no one has looked at yet (one item asked for: only the total is needed).
  const { data: pending } = useGetReportsQuery({ status: "pending", pageSize: 1 });
  const openReports = pending?.total ?? 0;

  return (
    <div className="flex min-h-full flex-col gap-7 px-4 py-6">
      <Link href={ADMIN_ROUTES.dashboard} onClick={onNavigate} className="self-start rounded-xl px-2">
        <AdminBrand />
      </Link>

      <nav aria-label="Admin" className="flex flex-col gap-7">
        {ADMIN_NAV.map((section) => (
          <div key={section.heading} className="flex flex-col gap-1">
            <h2 className="px-3 pb-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-muted">{section.heading}</h2>
            <ul className="flex flex-col gap-1">
              {section.items.map((item) => {
                const active = isAdminNavActive(item, pathname);
                const Icon = item.icon;
                const badge = item.badge === "reports" && openReports > 0 ? openReports : null;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] transition",
                        active ? "bg-brand-50 font-semibold text-brand-500" : "font-medium text-gray-700 hover:bg-gray-50 hover:text-foreground"
                      )}
                    >
                      <Icon className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden />
                      {item.label}
                      {badge !== null && (
                        <span className="ml-auto flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-brand-500 px-1.5 text-xs font-bold text-white">
                          {badge}
                          <span className="sr-only"> pending</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sticky bottom-0 mt-auto bg-white pt-2">
        <AccountMenu admin={admin} />
      </div>
    </div>
  );
}
