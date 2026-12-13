import { z } from "zod";

import {
  ACCOUNT_STATUSES,
  ATTRACTION_TYPES,
  DESTINATION_CATEGORIES,
  INTENSITIES,
  INTERESTS,
  PROVINCES,
  RECORD_STATUSES,
  TIME_SLOTS,
  VERIFICATION_STATUSES,
} from "../constants.js";
import { pagingShape, slugOrIdParam, textParam } from "./common.js";

// Admin input. These schemas check the SHAPE (right keys, right types, sane
// sizes). The models then check the business rules (Nepal coordinates, unique
// names, "verified needs a source", ...) and their messages are returned too.

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const text = (max) => z.string().trim().max(max);
const required = (max, min = 1) => z.string().trim().min(min).max(max);
const money = z.number().int().min(0).max(1_000_000);

const nonEmpty = (schema) =>
  schema.refine((value) => Object.keys(value).length > 0, "Send at least one field to change.");

// ---------- Users ----------

export const userStatusBody = z.strictObject({ status: z.enum(ACCOUNT_STATUSES) });

// ---------- Shared pieces ----------

const point = z.strictObject({
  type: z.literal("Point").optional(),
  coordinates: z.tuple([z.number(), z.number()]),
});

const image = z.strictObject({
  url: required(2000),
  alt: text(200).optional(),
  credit: text(200).optional(),
});

const dataQuality = {
  dataSource: z.strictObject({ name: text(120).optional(), url: text(500).optional() }).optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
  lastVerifiedAt: z.coerce.date().nullable().optional(),
};

// ---------- Destinations ----------

const dailyCost = z.strictObject({ stay: money, food: money, localTransport: money });

const destinationShape = {
  name: required(60, 2),
  tagline: required(100, 5),
  description: required(600, 20),
  province: z.enum(PROVINCES),
  district: text(60).optional(),
  municipality: text(80).optional(),
  category: z.enum(DESTINATION_CATEGORIES).optional(),
  region: text(60).optional(),
  location: point.nullable().optional(),
  images: z.array(image).max(10).optional(),
  interests: z.array(z.enum(INTERESTS)).min(1).max(30),
  bestSeason: required(40),
  altitudeM: z.number().int().min(0).max(9000),
  recommendedDays: z.number().int().min(1).max(30),
  rating: z.number().min(0).max(5).nullable().optional(),
  popular: z.boolean().optional(),
  featured: z.boolean().optional(),
  costPerDay: z.strictObject({ budget: dailyCost, standard: dailyCost, premium: dailyCost }),
  fromKathmandu: z.strictObject({
    distanceKm: z.number().min(0).max(2000),
    hours: z.number().min(0).max(48),
    mode: required(160),
  }),
  status: z.enum(RECORD_STATUSES).optional(),
  ...dataQuality,
};

// The slug can be chosen when the destination is created and never changes.
export const createDestinationBody = z.strictObject({
  ...destinationShape,
  slug: text(80).regex(SLUG, "Use lowercase letters, digits and single hyphens.").optional(),
});

export const updateDestinationBody = nonEmpty(z.strictObject(destinationShape).partial());

// ---------- Attractions ----------

const openingPeriod = z.strictObject({
  day: z.number().int().min(0).max(6),
  opens: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM."),
  closes: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM."),
});

const attractionShape = {
  name: required(80, 2),
  type: z.enum(ATTRACTION_TYPES),
  description: text(400).optional(),
  location: point.nullable().optional(),
  entryFee: z.number().int().min(0).max(100_000).nullable().optional(),
  visitDurationHours: z.number().min(0.25).max(24).nullable().optional(),
  openingHours: z.array(openingPeriod).max(21).optional(),
  images: z.array(image).max(10).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  ...dataQuality,
};

export const createAttractionBody = z.strictObject({ destination: slugOrIdParam, ...attractionShape });
// The destination of an existing attraction is not changed (delete and re-create instead).
export const updateAttractionBody = nonEmpty(z.strictObject(attractionShape).partial());

// ---------- Activities ----------

const activityShape = {
  name: required(80, 2),
  description: text(300).optional(),
  category: z.enum(INTERESTS),
  durationHours: z.number().min(0.5).max(24),
  costPerPerson: money,
  intensity: z.enum(INTENSITIES).optional(),
  bestTime: z.enum(TIME_SLOTS).optional(),
  seasonalAvailability: z.array(z.number().int().min(1).max(12)).max(12).optional(),
  restrictions: z.array(required(200)).max(10).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  ...dataQuality,
};

export const createActivityBody = z.strictObject({ destination: slugOrIdParam, ...activityShape });
export const updateActivityBody = nonEmpty(z.strictObject(activityShape).partial());

// ---------- List queries ----------

const catalogSorts = z.enum(["name", "-name", "createdAt", "-createdAt"]);

export const adminDestinationsQuery = z.strictObject({
  ...pagingShape(),
  status: z.enum(RECORD_STATUSES).optional(),
  q: textParam.optional(),
  sort: catalogSorts.optional(),
});

export const adminAttractionsQuery = z.strictObject({
  ...pagingShape(),
  destination: slugOrIdParam.optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  type: z.enum(ATTRACTION_TYPES).optional(),
  q: textParam.optional(),
  sort: catalogSorts.optional(),
});

export const adminActivitiesQuery = z.strictObject({
  ...pagingShape(),
  destination: slugOrIdParam.optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  category: z.enum(INTERESTS).optional(),
  q: textParam.optional(),
  sort: catalogSorts.optional(),
});
