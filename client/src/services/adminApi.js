import api from "./api";

// Calls to /api/admin (administrator only; the server checks the role on
// every request). Users now; the catalog and the overview are added in the
// next parts.

const PAGE_SIZE = 100; // the server's maximum
const MAX_PAGES = 50; // a safety stop, never reached in practice

/**
 * Every account, newest first. The Manage users table searches, filters and
 * sorts in the browser, so it needs the whole list: this reads it page by
 * page. (For a very large user base the table should move to server paging.)
 */
export async function fetchAllUsers(signal) {
  const users = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = await api.get("/admin/users", {
      params: { page, limit: PAGE_SIZE, sort: "-createdAt" },
      signal,
    });
    users.push(...response.data.data);
    totalPages = response.data.meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages && page <= MAX_PAGES);

  return users;
}

/** One account with its trip and notification counts. */
export const fetchUserRequest = async (id, signal) =>
  (await api.get(`/admin/users/${id}`, { signal })).data.data;

/** "active" or "inactive". Deactivating ends the person's sessions at once. */
export const setUserStatusRequest = async (id, status) =>
  (await api.patch(`/admin/users/${id}/status`, { status })).data.data;

/** Deletes the account with its trips, versions, notifications and sessions. */
export const deleteUserRequest = async (id) => (await api.delete(`/admin/users/${id}`)).data.data;
