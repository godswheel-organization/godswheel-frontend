import { useDispatch } from "react-redux";
import type { AdminStore } from "./adminStore";

export const useAdminDispatch = () => useDispatch<AdminStore["dispatch"]>();
