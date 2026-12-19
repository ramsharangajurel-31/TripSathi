import mongoose from "mongoose";

import {
  ACCOMMODATION_TYPES,
  BUDGET_TIERS,
  INTENSITIES,
  INTERESTS,
  PACES,
  TRANSPORT_TYPES,
} from "../constants.js";
import { DEFAULT_PREFERENCES, TRIP_LIMITS } from "../services/planner/options.js";
import { NATIONALITIES } from "../services/planner/parkFees.js";
import { whole } from "./shared.js";

const { Schema } = mongoose;

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^[A-Za-z0-9_-]{1,60}$/;

export const MAX_ITEMS_PER_SLOT = 6;

// A calendar date as "YYYY-MM-DD". Whether it is a REAL date (not 2027-02-31)
// is checked by the Trip model, which can use the date helpers.
export const tripDate = () => ({
  type: String,
  required: [true, "A date is required."],
  match: [DATE, "Use the format YYYY-MM-DD."],
});

const money = () => ({ type: Number, required: true, min: 0, max: 1_000_000, validate: whole });

export const travelersSchema = new Schema(
  {
    adults: {
      type: Number,
      required: true,
      min: TRIP_LIMITS.minAdults,
      max: TRIP_LIMITS.maxAdults,
      validate: whole,
    },
    children: { type: Number, default: 0, min: 0, max: TRIP_LIMITS.maxChildren, validate: whole },
  },
  { _id: false }
);

export const budgetSchema = new Schema(
  {
    total: { type: Number, required: true, min: TRIP_LIMITS.minBudget, max: TRIP_LIMITS.maxBudget, validate: whole },
    category: { type: String, enum: BUDGET_TIERS, required: true },
  },
  { _id: false }
);

export const preferencesSchema = new Schema(
  {
    accommodation: { type: String, enum: ACCOMMODATION_TYPES, default: DEFAULT_PREFERENCES.accommodation },
    transport: { type: String, enum: TRANSPORT_TYPES, default: DEFAULT_PREFERENCES.transport },
    intensity: { type: String, enum: INTENSITIES, default: DEFAULT_PREFERENCES.intensity },
    pace: { type: String, enum: PACES, default: DEFAULT_PREFERENCES.pace },
    nationality: { type: String, enum: NATIONALITIES, default: DEFAULT_PREFERENCES.nationality },
    special: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { _id: false }
);

// A snapshot of one protected area's entry fee, taken when the plan was made
// (see services/planner/parkFees.js). Fees are rupees per person per entry.
export const parkFeeSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true, maxlength: 80, match: SLUG },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    category: { type: String, trim: true, maxlength: 40 },
    fees: {
      nepali: { type: Number, required: true, min: 0, max: 100_000, validate: whole },
      saarc: { type: Number, required: true, min: 0, max: 100_000, validate: whole },
      foreigner: { type: Number, required: true, min: 0, max: 100_000, validate: whole },
    },
    childFreeBelowAge: { type: Number, min: 0, max: 18, default: 10, validate: whole },
    destinations: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
    verificationStatus: { type: String, enum: ["estimated", "verified"], default: "estimated" },
    checkedOn: { type: String, trim: true, maxlength: 10 },
    sourceName: { type: String, trim: true, maxlength: 120 },
  },
  { _id: false }
);

// ---------- The plan: days, time slots, activities ----------

// A cost line (transport, stay or food): what it is and the cost per person.
const lineSchema = new Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 400 },
    costPerPerson: money(),
  },
  { _id: false }
);

// One planned activity. activityId is the catalog id, or null for a custom
// activity the traveller added by hand.
const itemSchema = new Schema(
  {
    id: { type: String, required: true, match: KEY },
    activityId: { type: String, default: null, maxlength: 60 },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    category: { type: String, enum: INTERESTS, required: true },
    durationHours: { type: Number, min: 0.5, max: 24 },
    costPerPerson: money(),
    notes: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { _id: false }
);

const slotList = () => ({
  type: [itemSchema],
  default: [],
  validate: {
    validator: (list) => list.length <= MAX_ITEMS_PER_SLOT,
    message: `A time of day can hold at most ${MAX_ITEMS_PER_SLOT} activities.`,
  },
});

const slotsSchema = new Schema(
  { morning: slotList(), afternoon: slotList(), evening: slotList() },
  { _id: false }
);

export const daySchema = new Schema(
  {
    id: { type: String, required: true, match: KEY },
    dayNumber: { type: Number, required: true, min: 1, max: TRIP_LIMITS.maxDays, validate: whole },
    destinationId: { type: String, required: true, maxlength: 80, match: SLUG },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    transport: { type: lineSchema, required: true },
    accommodation: { type: lineSchema, default: null }, // null on the last day: no overnight stay
    food: { type: lineSchema, required: true },
    slots: { type: slotsSchema, default: () => ({}) },
    notes: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { _id: false }
);

export const maxDays = {
  validator: (list) => list.length <= TRIP_LIMITS.maxDays,
  message: `A trip can have at most ${TRIP_LIMITS.maxDays} days.`,
};

// ---------- Planner output ----------

// Written by the SERVER only (never taken from a request): a coded warning
// such as ACTIVITIES_REMOVED or OVER_BUDGET, plus the facts behind it.
export const warningSchema = new Schema(
  {
    code: { type: String, required: true, match: /^[A-Z_]{3,40}$/ },
    message: { type: String, required: true, maxlength: 600 },
    details: { type: Schema.Types.Mixed },
  },
  { _id: false }
);

export const metadataSchema = new Schema(
  {
    generator: { type: String, maxlength: 40 },
    plannerVersion: { type: Number, min: 1, validate: whole },
    fitBudget: { type: Boolean },
  },
  { _id: false }
);