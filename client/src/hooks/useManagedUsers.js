import { useCallback } from "react";

import useServerQuery from "./useServerQuery";
import { deleteUserRequest, fetchAllUsers, setUserStatusRequest } from "../services/adminApi";
import { toApiError } from "../services/api";

const NO_USERS = [];

/**
 * The real accounts, for the admin "Manage users" page.
 *
 *   const { users, loading, error, reload, setUserStatus, deleteUser } = useManagedUsers();
 *
 *  users                      every account (no passwords), each with `tripCount`
 *  loading / error / reload   state of the first load
 *  setUserStatus(id, status)  "active" | "inactive" -> { ok: true } or { ok: false, error }
 *  deleteUser(id)             -> { ok: true, removedTrips } or { ok: false, error }
 *
 * The server enforces the rules (an administrator cannot deactivate or delete
 * their own account or another administrator). After a change the list is
 * read again, so the table always shows what the server holds.
 */
export default function useManagedUsers() {
  const { data, loading, error, reload } = useServerQuery("admin-users", (signal) => fetchAllUsers(signal));

  const setUserStatus = useCallback(
    async (id, status) => {
      try {
        await setUserStatusRequest(id, status);
        reload();
        return { ok: true };
      } catch (failure) {
        return { ok: false, error: toApiError(failure).message };
      }
    },
    [reload]
  );

  const deleteUser = useCallback(
    async (id) => {
      try {
        const result = await deleteUserRequest(id);
        reload();
        return { ok: true, removedTrips: result?.removed?.trips ?? 0 };
      } catch (failure) {
        return { ok: false, error: toApiError(failure).message };
      }
    },
    [reload]
  );

  return { users: data ?? NO_USERS, loading, error, reload, setUserStatus, deleteUser };
}
