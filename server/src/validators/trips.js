import { z } from "zod";

import {
  ACCOMMODATION_TYPES,
  INTENSITIES,
  INTERESTS,
  PACES,
  TIME_SLOTS,
  TRANSPORT_TYPES,
} from "../constants.js";
import { MAX_ITEMS_PER_SLOT } from "../models/tripParts.js";
import { EXPENSE_KEYS, MAX_EXPENSES, MAX_EXPENSE_AMOUNT } from "../services/expenseSummary.js";
import { parseDate } from "../services/planner/dates.js";
import { CHECKLIST_GROUPS, MAX_CHECKLIST_ITEMS } from "../services/checklistBuilder.js";
import { formatCurrency } from "../services/planner/format.js";
import { TRIP_LIMITS } from "../services/planner/options.js";
import { CONFIRMATION_KEYS } from "../services/readiness.js";
import { TRAVELLER_PRIORITIES } from "../services/planner/scoring/constants.js";
import { flagParam, intParam, pagingShape, textParam } from "./common.js";

// strictObject everywhere: a request cannot carry a field that is not listed
// ("user", "saved", "version", "days" on create ...). That is the
// mass-assignment protection.

const shortText = (max) => z.string().max(max, `Must be at most ${max} characters.`);

// Creating a trip. Everything is optional HERE on purpose: this layer only
// checks types, sizes and unknown fields. The planner then checks every rule
// and reports ALL problems at once (a missing field gets its friendly message).
export const createTripBody = z.strictObject({
  startingLocation: shortText(40).optional(),
  destinationIds: z.array(shortText(80)).max(20, "Too many destinations.").optional(),
  departureDate: shortText(10).optional(),
  returnDate: shortText(10).optional(),
  adults: z.number().optional(),
  children: z.number().optional(),
  budgetTotal: z.number().optional(),
  budgetCategory: shortText(20).optional(),
  interests: z.array(shortText(30)).max(30, "Too many interests.").optional(),
  preferences: z
    .strictObject({
      accommodation: shortText(20).optional(),
      transport: shortText(20).optional(),
      intensity: shortText(20).optional(),
      pace: shortText(20).optional(),
      nationality: shortText(20).optional(),
      special: shortText(300).optional(),
    })
    .optional(),
  description: shortText(500).optional(),
  notes: shortText(500).optional(),
});

// ---------- Editing ----------
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,60}$/;
const CATALOG_ID = /^[A-Za-z0-9:_-]{1,60}$/;

// One activity. "id" is optional: a NEW activity gets an id from the server.
const itemBody = z.strictObject({
  id: z.string().regex(ID, "Invalid id.").optional(),
  activityId: z.string().regex(CATALOG_ID, "Invalid activity id.").nullable().optional(),
  name: z.string().trim().min(2, "Activity name must be at least 2 characters.").max(80, "Activity name must be 80 characters or fewer."),
  category: z.enum(INTERESTS),
  durationHours: z.number().min(0.5, "Duration must be at least 0.5 hours.").max(24, "Duration must be at most 24 hours.").optional(),
  costPerPerson: z
    .number()
    .int("Cost must be a whole number.")
    .min(0, "Cost cannot be negative.")
    .max(1_000_000, "Cost is too high."),
  notes: z.string().trim().max(300, "Notes must be 300 characters or fewer.").optional(),
});

const slotList = z.array(itemBody).max(MAX_ITEMS_PER_SLOT, `A time of day can hold at most ${MAX_ITEMS_PER_SLOT} activities.`);

// A day edit carries ONLY the day's id, its note and its activities. Day
// titles, destinations and the transport, stay and food lines belong to the
// planner and cannot be sent.
const dayEdit = z.strictObject({
  id: z.string().regex(ID, "Invalid id."),
  notes: z.string().trim().max(300, "Notes must be 300 characters or fewer.").optional(),
  slots: z.strictObject(Object.fromEntries(TIME_SLOTS.map((slot) => [slot, slotList.optional()]))).optional(),
});

export const updateTripBody = z
  .strictObject({
    baseVersion: z.number().int("baseVersion must be a whole number.").min(1, "baseVersion must be at least 1."),
    title: z.string().trim().min(3, "Title must be at least 3 characters.").max(100, "Title must be 100 characters or fewer.").optional(),
    departureDate: z.string().regex(DATE, "Use the format YYYY-MM-DD.").optional(),
    adults: z.number().int().min(TRIP_LIMITS.minAdults).max(TRIP_LIMITS.maxAdults).optional(),
    children: z.number().int().min(0).max(TRIP_LIMITS.maxChildren).optional(),
    budgetTotal: z
      .number()
      .int()
      .min(TRIP_LIMITS.minBudget, `Budget must be at least ${formatCurrency(TRIP_LIMITS.minBudget)}.`)
      .max(TRIP_LIMITS.maxBudget, `Budget must be ${formatCurrency(TRIP_LIMITS.maxBudget)} or less.`)
      .optional(),
    notes: z.string().trim().max(500, "Notes must be 500 characters or fewer.").optional(),
    days: z.array(dayEdit).max(TRIP_LIMITS.maxDays).optional(),
  })
  .refine(
    (body) => Object.keys(body).some((key) => key !== "baseVersion"),
    "Send at least one field to change."
  );

export const savedBody = z.strictObject({ saved: z.boolean() });

// Any text is accepted here on purpose: a malformed id and a missing trip must
// get the SAME 404 (decided in tripStore.service.js).
export const tripIdParams = z.strictObject({ id: z.string().min(1).max(100) });

export const tripListQuery = z.strictObject({
  ...pagingShape(),
  saved: flagParam.optional(),
  status: z.enum(["upcoming", "ongoing", "completed"]).optional(),
  q: textParam.optional(),
  sort: z
    .enum(["newest", "oldest", "departure", "-departure", "title", "-title", "cost", "-cost"])
    .optional(),
});

// ---------- Planning ----------

// Previewing takes exactly the same requirements as creating a trip.
export const previewTripBody = createTripBody;

// What the plan is judged on: used by the optimizer, alternatives, what-if and compare.
const priority = z.enum(TRAVELLER_PRIORITIES, { message: `Priority must be one of: ${TRAVELLER_PRIORITIES.join(", ")}.` });
export const priorityQuery = z.strictObject({ priority: priority.optional() });

// What-if: send only what should change; everything else stays as the trip
// has it. Number ranges are checked by the planner, which reports them all.
const scenarioFields = {
  budgetTotal: z.number().int().optional(),
  days: z.number().int().optional(),
  adults: z.number().int().optional(),
  children: z.number().int().optional(),
  accommodation: z.enum(ACCOMMODATION_TYPES).optional(),
  transport: z.enum(TRANSPORT_TYPES).optional(),
  intensity: z.enum(INTENSITIES).optional(),
  pace: z.enum(PACES).optional(),
  excluded: z.array(z.string().regex(CATALOG_ID, "Invalid activity id.")).max(200, "Too many activities.").optional(),
  departureDate: z.string().regex(DATE, "Use the format YYYY-MM-DD.").optional(),
  destinationIds: z.array(z.string().regex(CATALOG_ID, "Invalid place.")).min(1).max(4, "Choose at most 4 places.").optional(),
};

export const scenarioBody = z.strictObject({ ...scenarioFields, priority: priority.optional() });

// Up to 4 scenarios side by side. Each may carry a short name.
export const boardBody = z.strictObject({
  scenarios: z.array(z.strictObject({ name: z.string().max(40).optional(), ...scenarioFields })).min(1).max(4, "Compare at most 4 scenarios."),
  priority: priority.optional(),
});

// Trip ids are checked by the service, which answers 404 for anything that is
// not one of your trips (so a malformed id and a missing trip look the same).
export const compareBody = z.strictObject({
  a: z.string().min(1).max(100),
  b: z.string().min(1).max(100),
  priority: priority.optional(),
});

const baseVersion = z.number().int("baseVersion must be a whole number.").min(1, "baseVersion must be at least 1.");

export const regenerateBody = z.strictObject({ baseVersion, fitBudget: z.boolean().optional() });
export const weatherApplyBody = z.strictObject({ baseVersion, proposalId: z.string().min(3).max(200) });
export const restoreBody = z.strictObject({ baseVersion });

export const versionParams = z.strictObject({
  id: z.string().min(1).max(100),
  version: intParam({ min: 1, max: 1_000_000, label: "version" }),
});

// The whole packing list, sent back after every change.
export const checklistBody = z.strictObject({
  items: z
    .array(
      z.strictObject({
        id: z.string().trim().min(1).max(40),
        group: z.enum(CHECKLIST_GROUPS),
        label: z.string().trim().min(1, "Write something for the item.").max(80, "Keep an item to 80 characters."),
        done: z.boolean(),
        custom: z.boolean().optional(),
      })
    )
    .max(MAX_CHECKLIST_ITEMS, `A checklist can have up to ${MAX_CHECKLIST_ITEMS} items.`)
    .refine((list) => new Set(list.map((entry) => entry.id)).size === list.length, "Each item needs its own id."),
});

// The whole list of expenses, sent back after every change.
export const expensesBody = z.strictObject({
  items: z
    .array(
      z.strictObject({
        id: z.string().trim().min(1).max(40),
        date: z.string().regex(DATE, "Use the format YYYY-MM-DD.").refine((value) => parseDate(value) !== null, "Enter a real date."),
        category: z.enum(EXPENSE_KEYS),
        amount: z
          .number()
          .int("Enter a whole number of rupees.")
          .min(1, "The amount must be at least NPR 1.")
          .max(MAX_EXPENSE_AMOUNT, "That amount is too large."),
        note: z.string().trim().max(80, "Keep a note to 80 characters.").optional(),
      })
    )
    .max(MAX_EXPENSES, `You can record up to ${MAX_EXPENSES} expenses for one trip.`)
    .refine((list) => new Set(list.map((entry) => entry.id)).size === list.length, "Each expense needs its own id."),
});

// "Plan again": the new departure date (and, if wanted, a title).
export const duplicateBody = z.strictObject({
  departureDate: z.string().regex(DATE, "Use the format YYYY-MM-DD.").refine((value) => parseDate(value) !== null, "Enter a real date."),
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(100, "Title must be 100 characters or fewer.").optional(),
});

export const readinessBody = z.strictObject({
  confirmed: z.array(z.enum(CONFIRMATION_KEYS)).max(CONFIRMATION_KEYS.length),
});
