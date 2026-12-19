// What the administrator's "System" card shows. Read only. It reports whether
// things are configured, not their secrets.

import mongoose from "mongoose";

import { env } from "../config/env.js";
import { getCounters } from "./health/counters.js";

const DB_STATES = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };

export function getSystemStatus(now = Date.now()) {
  const counters = getCounters(now);

  return {
    database: DB_STATES[mongoose.connection.readyState] ?? "unknown",
    environment: env.nodeEnv ?? process.env.NODE_ENV ?? "unknown",
    configured: {
      email: Boolean(env.mail?.host),
      aiAssistant: Boolean(env.ai.enabled),
      aiProvider: env.ai.enabled ? env.ai.provider : null,
    },
    weatherSource: "Open-Meteo (no key needed)",
    counters: {
      requests: counters.requests,
      serverErrors: counters.serverErrors,
      rateLimited: counters.rateLimited,
      failedLogins: counters.failedLogins,
    },
    uptimeSeconds: counters.uptimeSeconds,
    since: counters.since,
    note: "These counts are kept in server memory and start again from zero whenever the server restarts. They are not stored anywhere.",
  };
}
