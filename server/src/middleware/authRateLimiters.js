import { createRateLimiter } from "./rateLimiter.js";

const MINUTE = 60 * 1000;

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

    // Calls to the AI model cost money, so they are limited per connection.
    ai: createRateLimiter({
      windowMs: 60 * MINUTE,
      limit: 40,
      message: "You have asked the assistant a lot of questions. Please try again in a little while.",
      ...overrides.ai,
    }),

    refresh: createRateLimiter({
      windowMs: 15 * MINUTE,
      limit: 120,
      message: "Too many session refreshes. Please try again later.",
      ...overrides.refresh,
    }),
  };
}