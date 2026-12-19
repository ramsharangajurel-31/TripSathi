import { countRequest } from "../services/health/counters.js";

/** Counts every finished API request for the administrator's system card. Never changes a response. */
export function requestStats(req, res, next) {
  res.on("finish", () => countRequest({ method: req.method, path: req.originalUrl.split("?")[0], status: res.statusCode }));
  next();
}
