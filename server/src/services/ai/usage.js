// Records AI calls (debt D16) and summarizes them for administrators.
// No question or answer text is ever stored here. Recording never breaks a reply.

import { env } from "../../config/env.js";
import { AiUsage } from "../../models/index.js";
import { logger } from "../../utils/logger.js";

/**
 * Runs `work(meta)` and records one usage line, whether it worked or not.
 * `work` fills `meta` with { inputTokens, outputTokens, calls, fallback }.
 * Returns what `work` returns; rethrows what it throws.
 */
export async function withUsage({ feature, userId }, work, { now = () => Date.now() } = {}) {
  const meta = {};
  const started = now();
  let status = "ok";
  let errorCode;

  try {
    return await work(meta);
  } catch (error) {
    status = "error";
    errorCode = String(error?.code ?? error?.name ?? "ERROR").slice(0, 60);
    throw error;
  } finally {
    await recordUsage({
      user: userId,
      feature,
      provider: env.ai.provider,
      model: env.ai.model,
      inputTokens: meta.inputTokens ?? 0,
      outputTokens: meta.outputTokens ?? 0,
      modelCalls: meta.calls ?? 0,
      latencyMs: Math.max(0, now() - started),
      status,
      errorCode,
      toolsUsed: meta.toolsUsed ?? [],
      fallback: Boolean(meta.fallback),
    });
  }
}

export async function recordUsage(entry) {
  try {
    await AiUsage.create(entry);
  } catch (error) {
    logger.warn({ err: error }, "Could not record AI usage");
  }
}

/** Estimated US-dollar cost, or null when no price is set in .env. */
export function estimateCost(inputTokens, outputTokens, prices = env.ai) {
  if (prices.priceInputPer1k === null || prices.priceOutputPer1k === null) return null;
  const cost = (inputTokens / 1000) * prices.priceInputPer1k + (outputTokens / 1000) * prices.priceOutputPer1k;
  return Math.round(cost * 10000) / 10000;
}

/** Counts per feature and status over the last `days` days, with token totals and average time. */
export async function summarizeUsage({ days = 30, now = Date.now() } = {}) {
  const since = new Date(now - days * 24 * 60 * 60 * 1000);
  const [rows, errorRows] = await Promise.all([
    AiUsage.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: { feature: "$feature", status: "$status" },
        calls: { $sum: 1 },
        inputTokens: { $sum: "$inputTokens" },
        outputTokens: { $sum: "$outputTokens" },
        avgLatencyMs: { $avg: "$latencyMs" },
        fallbacks: { $sum: { $cond: ["$fallback", 1, 0] } },
      },
    },
    ]),
    // Why calls failed: the error code stored with each failed call (never any question or answer text).
    AiUsage.aggregate([
      { $match: { createdAt: { $gte: since }, status: "error" } },
      { $group: { _id: { feature: "$feature", code: { $ifNull: ["$errorCode", "ERROR"] } }, count: { $sum: 1 }, lastAt: { $max: "$createdAt" } } },
      { $sort: { lastAt: -1 } },
    ]),
  ]);

  const items = rows
    .map((row) => ({
      feature: row._id.feature,
      status: row._id.status,
      calls: row.calls,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      avgLatencyMs: Math.round(row.avgLatencyMs),
      fallbacks: row.fallbacks,
    }))
    .sort((a, b) => a.feature.localeCompare(b.feature) || a.status.localeCompare(b.status));

  const inputTokens = items.reduce((sum, item) => sum + item.inputTokens, 0);
  const outputTokens = items.reduce((sum, item) => sum + item.outputTokens, 0);

  const errors = errorRows.map((row) => ({ feature: row._id.feature, code: row._id.code, count: row.count, lastAt: row.lastAt }));

  return {
    days,
    items,
    errors,
    totals: { calls: items.reduce((sum, item) => sum + item.calls, 0), inputTokens, outputTokens, estimatedCostUsd: estimateCost(inputTokens, outputTokens) },
    note: "Token counts come from the AI provider and are zero when it does not report them. Cost is an estimate, shown only when prices are set in server/.env. No question or answer text is stored.",
  };
}
