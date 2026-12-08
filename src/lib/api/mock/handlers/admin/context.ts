import { fail, type MockContext } from "../../http";
import { findAdmin } from "./auth";
import { loadAdminState } from "./state";

// Every admin handler starts here: the state (seeded from the live catalogue on first use) and who's acting.
// null when the catalogue couldn't be loaded (answer with catalogueUnavailable()).
export async function adminContext(context: MockContext) {
  try {
    const state = await loadAdminState(context);
    const admin = await findAdmin(context.store, context.adminId!);
    return { state, adminName: admin?.fullName ?? "An admin" };
  } catch {
    return null;
  }
}

export const catalogueUnavailable = () =>
  fail(503, "catalogue_unavailable", "Couldn't load the sermon catalogue from the GodsWheel API. Check the connection and try again.");
