// The tools the trip assistant may use. All are read-only, all work on the one
// trip the traveller opened, and the trip id and the user always come from the
// server session, never from the model: a tool has no "trip" argument to abuse.
// Arguments are checked with Zod. Results are trimmed before the model sees them.

import { z } from "zod";

import { getTripCosts } from "../planner/costs.js";
import { ToolError } from "./agent.js";
import { buildTripContext } from "./tripContext.js";

const PRIORITIES = ["balanced", "budget", "comfort", "interests"];
const noArgs = z.strictObject({});
const withPriority = z.strictObject({ priority: z.enum(PRIORITIES).optional() });

const NO_PARAMETERS = { type: "object", properties: {}, additionalProperties: false };
const PRIORITY_PARAMETERS = {
  type: "object",
  properties: { priority: { type: "string", enum: PRIORITIES, description: "What matters most. Optional." } },
  additionalProperties: false,
};

export const TOOL_DEFINITIONS = Object.freeze([
  { name: "get_trip_summary", description: "The traveller's trip: dates, days, activities, budget and the estimated total.", parameters: NO_PARAMETERS, schema: noArgs },
  { name: "get_costs", description: "Cost totals for the trip from the TripSathi cost calculator (NPR, sample estimates).", parameters: NO_PARAMETERS, schema: noArgs },
  { name: "get_risks", description: "Season, altitude, closure and hazard notes, permits to arrange, and how well the plan fits.", parameters: NO_PARAMETERS, schema: noArgs },
  { name: "get_weather_plan", description: "Weather rating for each trip day inside the 16-day forecast, and suggested changes. Empty beyond 16 days.", parameters: NO_PARAMETERS, schema: noArgs },
  { name: "compare_options", description: "Other ways to plan this trip (stay, transport, pace) with their cost and fit.", parameters: PRIORITY_PARAMETERS, schema: withPriority },
  { name: "suggest_alternatives", description: "Cheaper activities, similar destinations and cheaper stays for this trip.", parameters: PRIORITY_PARAMETERS, schema: withPriority },
]);

/** The definitions the model sees (no Zod schema). */
export const toolsForModel = () => TOOL_DEFINITIONS.map(({ name, description, parameters }) => ({ name, description, parameters }));

const pick = (item, keys) => Object.fromEntries(keys.filter((key) => item?.[key] !== undefined).map((key) => [key, item[key]]));

const trimFeasibility = (report) => ({
  classification: report.classification,
  riskClass: report.riskClass,
  problems: (report.items || []).slice(0, 8).map((item) => ({ code: item.code, severity: item.severity, hard: Boolean(item.hard), message: item.message })),
  permits: (report.permits || []).map((permit) => pick(permit, ["destinationId", "name", "restricted", "note"])),
  betterMonths: report.betterMonths,
  note: report.disclaimer,
});

const trimWeather = (plan) => ({
  destinations: plan.destinations.map((place) => pick(place, ["destinationId", "name", "status"])),
  days: plan.days.filter((day) => day.rating).map((day) => pick(day, ["dayNumber", "date", "rating", "reasons"])),
  suggestions: plan.proposals.slice(0, 5).map((proposal) => pick(proposal, ["type", "dayNumber", "activity", "toDayNumber", "replacement", "costChange", "reason"])),
  note: plan.disclaimer,
});

const trimOptions = (result) => ({
  budget: result.budget,
  currentTotal: result.current?.total,
  fitsBudget: result.fits,
  options: (result.options || []).slice(0, 4).map((option) => pick(option, ["label", "title", "total", "saving", "classification", "explanation", "scenario"])),
});

const trimAlternatives = (result) => ({
  activitySwaps: (result.activities?.swaps || []).slice(0, 4).map((item) => pick(item, ["title", "savingTotal", "reason", "classification"])),
  moreToExplore: (result.activities?.explore || []).slice(0, 4).map((item) => pick(item, ["title", "reason"])),
  destinations: (result.destinations || []).slice(0, 4).map((item) => pick(item, ["title", "reason"])),
  stays: (result.accommodation || []).slice(0, 3).map((item) => pick(item, ["title", "savingTotal", "reason"])),
});

/**
 * Builds the executor for one signed-in user's one trip.
 * `service` supplies the data (the real trips service in production, a fake in tests):
 *   { getTrip(userId, tripId) -> plain trip, getFeasibility, getWeatherPlan, getOptimization, getAlternatives }
 */
export function createTripToolRunner({ userId, tripId, service }) {
  const handlers = {
    get_trip_summary: async () => buildTripContext(await service.getTrip(userId, tripId)),
    get_costs: async () => getTripCosts(await service.getTrip(userId, tripId)),
    get_risks: async () => trimFeasibility(await service.getFeasibility(userId, tripId)),
    get_weather_plan: async () => trimWeather(await service.getWeatherPlan(userId, tripId)),
    compare_options: async (args) => trimOptions(await service.getOptimization(userId, tripId, args)),
    suggest_alternatives: async (args) => trimAlternatives(await service.getAlternatives(userId, tripId, args)),
  };

  return async function executeTool(name, args) {
    const definition = TOOL_DEFINITIONS.find((tool) => tool.name === name);
    if (!definition || !handlers[name]) throw new ToolError("That tool does not exist.");

    const parsed = definition.schema.safeParse(args ?? {});
    if (!parsed.success) throw new ToolError("The tool arguments are not valid.");

    return handlers[name](parsed.data);
  };
}
