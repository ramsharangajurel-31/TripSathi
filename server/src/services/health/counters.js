// Simple counters for the administrator's system card. They live in server
// memory: they start at zero when the server starts and are lost on restart.
// Nothing is stored in the database and no request content is kept.

const state = { startedAt: Date.now(), serverErrors: 0, rateLimited: 0, failedLogins: 0, requests: 0 };

export const resetCounters = (now = Date.now()) => {
  Object.assign(state, { startedAt: now, serverErrors: 0, rateLimited: 0, failedLogins: 0, requests: 0 });
};

/** Counts one finished request. Pure bookkeeping: method, path and status only. */
export function countRequest({ method, path, status }) {
  state.requests += 1;
  if (status >= 500) state.serverErrors += 1;
  if (status === 429) state.rateLimited += 1;
  if (status === 401 && method === "POST" && /^\/api\/auth\/login\/?$/.test(path)) state.failedLogins += 1;
}

export function getCounters(now = Date.now()) {
  return { ...state, uptimeSeconds: Math.max(0, Math.floor((now - state.startedAt) / 1000)), since: new Date(state.startedAt).toISOString() };
}
