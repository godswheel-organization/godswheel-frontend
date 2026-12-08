import type { MockRoute } from "../../http";
import { adminAuthRoutes } from "./auth";
import { adminCurationRoutes } from "./curation";
import { adminHistoryRoutes } from "./history";
import { adminLibraryRoutes } from "./library";
import { adminReportRoutes } from "./reports";
import { adminSermonRoutes } from "./sermons";
import { adminUserRoutes } from "./users";

// The admin side's endpoints. Literal paths come before parameterised ones within each list.
export const adminRoutes: MockRoute[] = [
  ...adminAuthRoutes,
  ...adminSermonRoutes,
  ...adminLibraryRoutes,
  ...adminCurationRoutes,
  ...adminUserRoutes,
  ...adminReportRoutes,
  ...adminHistoryRoutes,
];
