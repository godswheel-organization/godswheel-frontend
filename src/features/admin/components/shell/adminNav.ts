import { Flag, History, Headphones, LayoutGrid, Star, Tag, Users, type LucideIcon } from "lucide-react";
import { ADMIN_FEATURES } from "../../lib/features";
import { ADMIN_ROUTES } from "../../lib/routes";

export interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  // Shows how many reports are pending.
  badge?: "reports";
}

export const ADMIN_NAV: { heading: string; items: AdminNavItem[] }[] = [
  {
    heading: "Content",
    items: [
      { label: "Dashboard", href: ADMIN_ROUTES.dashboard, icon: LayoutGrid },
      { label: "Sermons", href: ADMIN_ROUTES.sermons, icon: Headphones },
      { label: "Categories & Speakers", href: ADMIN_ROUTES.library, icon: Tag },
      { label: "Home & Curation", href: ADMIN_ROUTES.curation, icon: Star },
    ],
  },
  {
    heading: "People",
    items: [
      { label: "Users", href: ADMIN_ROUTES.users, icon: Users },
      { label: "Reports", href: ADMIN_ROUTES.reports, icon: Flag, badge: "reports" },
      ...(ADMIN_FEATURES.history ? [{ label: "History", href: ADMIN_ROUTES.history, icon: History }] : []),
    ],
  },
];

// The dashboard is lit on /admin only; the others on their own page and anything under it.
export function isAdminNavActive(item: AdminNavItem, pathname: string): boolean {
  if (item.href === ADMIN_ROUTES.dashboard) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
