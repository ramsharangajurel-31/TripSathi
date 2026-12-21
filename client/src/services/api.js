import { getLang } from "../i18n/lang";
import axios from "axios";

// ==========================================================================
// The one Axios instance for the whole app.
//
//  - Calls go to /api (same origin; Vite forwards them to the server).
//  - withCredentials sends the httpOnly login cookies. Tokens never touch
//    JavaScript, so there is nothing to store or leak here.
//  - If the short-lived access cookie has expired, the first 401 triggers
//    ONE refresh call (shared by every request that failed at the same
//    time), then the failed request is repeated once.
//  - If the refresh fails, the "tripsathi:session-ended" event tells
//    AuthContext to sign the user out.
// ==========================================================================

export const SESSION_ENDED_EVENT = "tripsathi:session-ended";

const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  timeout: 20000,
  headers: { Accept: "application/json" },
});

// Tells the server which language the website is in, so it can answer known messages in Nepali.
api.interceptors.request.use((config) => {
  if (getLang() === "ne") config.headers["Accept-Language"] = "ne";
  return config;
});

// Auth calls never trigger a refresh: a 401 there is a real answer
// (wrong password, no session), not an expired access cookie.
const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

let refreshing = null;

function refreshSession() {
  if (!refreshing) {
    refreshing = api
      .post("/auth/refresh", null, { skipRefresh: true })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    const status = error.response?.status;

    const canRefresh =
      status === 401 &&
      config &&
      !config.skipRefresh &&
      !config._retried &&
      !NO_REFRESH.some((path) => (config.url || "").startsWith(path));

    if (!canRefresh) throw error;

    config._retried = true;

    try {
      await refreshSession();
    } catch {
      window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
      throw error;
    }

    return api(config);
  }
);

// A server error with no message of ours in it usually means the API is not running or not
// reachable (the dev proxy answers 500, 502 or 504 with an empty body), not a fault in the request.
const fallbackMessage = (status) =>
  status >= 500 ? "The server is not answering right now. Please try again in a moment." : "Something went wrong. Please try again.";

/**
 * Turns any failed request into one plain object the pages can use:
 *   { message, code, status, fields: { email: "..." }, firstField }
 * `fields` comes from the server's validation details.
 */
export function toApiError(error) {
  const body = error?.response?.data?.error;

  if (!error?.response) {
    return {
      message:
        error?.code === "ECONNABORTED"
          ? "The server took too long to answer. Please try again."
          : "Cannot reach the server. Check your connection and try again.",
      code: "NETWORK_ERROR",
      status: 0,
      fields: {},
      firstField: null,
    };
  }

  const fields = {};
  if (Array.isArray(body?.details)) {
    for (const item of body.details) {
      if (item?.field && item.message && !fields[item.field]) {
        fields[item.field] = item.message;
      }
    }
  }
  const firstField = Object.keys(fields)[0] || null;

  return {
    message: (firstField && fields[firstField]) || body?.message || fallbackMessage(error.response.status),
    code: body?.code || "UNKNOWN",
    status: error.response.status,
    fields,
    firstField,
  };
}

export default api;