import { ipKeyGenerator } from "express-rate-limit";

import { sendError } from "../utils/apiResponse.js";
import { createRateLimiter } from "./rateLimiter.js";

const MINUTE = 60 * 1000;

// Requests per hour to the AI assistant. A visitor is counted by IP address, a
// signed-in user by account, so signing in gives a separate and larger allowance.
export const AI_LIMITS = Object.freeze({
  chat: Object.freeze({ visitor: 10, user: 60 }),
  extract: Object.freeze({ visitor: 5, user: 30 }),
});

/** Who a request counts against: the account when signed in, otherwise the IP address. */
export const aiKey = (req) => (req.user ? `user:${req.user.id}` : `ip:${ipKeyGenerator(req.ip ?? "")}`);

/**
 * One limiter for one AI feature. Needs optionalAuth before it, so that
 * req.user is set for signed-in people. overrides: { visitor, user } (numbers,
 * used by tests) and any express-rate-limit option.
 */
function createAiLimiter(kind, overrides = {}) {
  const { visitor = AI_LIMITS[kind].visitor, user = AI_LIMITS[kind].user, ...options } = overrides;
  return createRateLimiter({
    windowMs: 60 * MINUTE,
    limit: (req) => (req.user ? user : visitor),
    keyGenerator: aiKey,
    handler: (req, res) =>
      sendError(
        res,
        429,
        "RATE_LIMITED",
        req.user
          ? "You have used your AI questions for this hour. Please try again in a little while."
          : "You have used the free AI questions for this hour. Sign in to get more, or try again later."
      ),
    ...options,
  });
}

/**
 * Stricter limits for the endpoints attackers go after. `overrides` lets
 * tests use tiny limits. The limiter runs BEFORE validation, so malformed
 * attempts count too.
 */
export function createAuthLimiters(overrides = {}) {
  return {
    register: createRateLimiter({
      windowMs: 60 * MINUTE,
      limit: 10,
      message: "Too many accounts were created from this connection. Please try again later.",
      ...overrides.register,
    }),

    // Only FAILED sign-ins count, so normal use never hits the limit.
    login: createRateLimiter({
      windowMs: 15 * MINUTE,
      limit: 10,
      skipSuccessfulRequests: true,
      message: "Too many failed sign-in attempts. Please wait 15 minutes and try again.",
      ...overrides.login,
    }),

    // Wrong "current password" answers (profile email change, password
    // change). Only failures count.
    credentials: createRateLimiter({
      windowMs: 15 * MINUTE,
      limit: 15,
      skipSuccessfulRequests: true,
      message: "Too many failed attempts. Please wait 15 minutes and try again.",
      ...overrides.credentials,
    }),

    // Planner calculations that write nothing (preview, what-if, alternatives,
    // compare, regenerate). More generous than creating trips.
    planning: createRateLimiter({
      windowMs: 15 * MINUTE,
      limit: 200,
      message: "Too many planning requests. Please wait a few minutes and try again.",
      ...overrides.planning,
    }),

    // Creating a trip runs the planner and writes to the database.
    tripCreate: createRateLimiter({
      windowMs: 60 * MINUTE,
      limit: 60,
      message: "Too many trips were created from this connection. Please try again later.",
      ...overrides.tripCreate,
    }),

    // Asking for emails (password reset, verification): every request counts,
    // so nobody can use the app to flood an inbox.
    mail: createRateLimiter({
      windowMs: 60 * MINUTE,
      limit: 8,
      message: "Too many email requests. Please try again in an hour.",
      ...overrides.mail,
    }),

    // Calls to the AI model cost money, so they are limited: fewer for visitors
    // (per IP address), more for signed-in users (per account). The chat and
    // "describe your trip" are counted separately.
    aiChat: createAiLimiter("chat", overrides.aiChat),
    aiExtract: createAiLimiter("extract", overrides.aiExtract),

    refresh: createRateLimiter({
      windowMs: 15 * MINUTE,
      limit: 120,
      message: "Too many session refreshes. Please try again later.",
      ...overrides.refresh,
    }),
  };
}
