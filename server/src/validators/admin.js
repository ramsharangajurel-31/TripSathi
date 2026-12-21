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
  CONFIDENCE_LEVELS,
  SOURCE_TYPES,
  VERIFICATION_STATUSES,
  FESTIVAL_DATE_STATUSES,
  FESTIVAL_REVIEW_STATES,
} from "../constants.js";
import { intParam, objectIdParam, pagingShape, slugOrIdParam, textParam } from "./common.js";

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
  sourceType: z.enum(SOURCE_TYPES).optional(),
  validFrom: z.coerce.date().nullable().optional(),
  validUntil: z.coerce.date().nullable().optional(),
  confidence: z.enum(CONFIDENCE_LEVELS).optional(),
  reviewedBy: text(120).optional(),
  reviewedAt: z.coerce.date().nullable().optional(),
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
  localExperience: z.boolean().optional(),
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

// ---------- Park entry fees ----------

const fee = z.number().int().min(0).max(100_000);
const slugText = text(80).regex(SLUG, "Use lowercase letters, digits and single hyphens.");

const protectedAreaShape = {
  fees: z.strictObject({ nepali: fee.optional(), saarc: fee.optional(), foreigner: fee.optional() }),
  childFreeBelowAge: z.number().int().min(0).max(18),
  vatNote: text(300),
  sourceNote: text(400),
  checkedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD."),
  destinations: z.array(slugText).max(40),
  status: z.enum(RECORD_STATUSES),
  ...dataQuality,
};

// Areas are loaded from the CSV (npm run seed:parks); here they are corrected and verified.
export const updateProtectedAreaBody = nonEmpty(z.strictObject(protectedAreaShape).partial());

export const adminProtectedAreasQuery = z.strictObject({
  ...pagingShape(),
  status: z.enum(RECORD_STATUSES).optional(),
  verification: z.enum(VERIFICATION_STATUSES).optional(),
  q: textParam.optional(),
});

// ---------- Route legs ----------

const legShape = {
  distanceKm: z.number().min(0).max(2000),
  hours: z.number().min(0).max(48),
  fare: z.number().int().min(0).max(200_000),
  durationMinutes: z.number().int().min(0).max(3000),
  confidence: z.enum(["low", "medium", "high"]),
  note: text(300),
  status: z.enum(RECORD_STATUSES),
  ...dataQuality,
};

export const createRouteLegBody = z.strictObject({
  from: slugText,
  to: slugText,
  mode: z.enum(["road", "flight"]),
  ...legShape,
  distanceKm: legShape.distanceKm, // required on create (flights may use 0)
  hours: legShape.hours.optional(),
  fare: legShape.fare.optional(),
  durationMinutes: legShape.durationMinutes.optional(),
  confidence: legShape.confidence.optional(),
  note: legShape.note.optional(),
  status: legShape.status.optional(),
});

// The pair and the mode never change: delete the leg and create a new one instead.
export const updateRouteLegBody = nonEmpty(z.strictObject(legShape).partial());

export const adminRouteLegsQuery = z.strictObject({
  ...pagingShape(),
  mode: z.enum(["road", "flight"]).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  verification: z.enum(VERIFICATION_STATUSES).optional(),
  method: z.enum(["seed-estimate", "osrm", "manual"]).optional(),
  q: textParam.optional(),
});

// ---------- Risk profiles ----------

const months = z.array(z.number().int().min(1).max(12)).max(12);
const riskShape = {
  remote: z.boolean(),
  flightDependent: z.boolean(),
  closedMonths: months,
  closedNote: text(160),
  hazards: z
    .array(
      z.strictObject({
        type: z.enum(["monsoon-road", "snow-cold", "flight-weather", "landslide", "other"]),
        months: months.min(1),
        severity: z.enum(["moderate", "high", "severe"]),
        note: required(240, 5),
      })
    )
    .max(12),
  permits: z
    .array(z.strictObject({ name: required(100, 2), restricted: z.boolean().optional(), note: text(300).optional() }))
    .max(6),
  note: text(400),
  status: z.enum(RECORD_STATUSES),
  ...dataQuality,
};

// Profiles are loaded by `npm run seed:risk`; here they are corrected and verified.
export const updateRiskProfileBody = nonEmpty(z.strictObject(riskShape).partial());

export const adminRiskProfilesQuery = z.strictObject({
  ...pagingShape(),
  status: z.enum(RECORD_STATUSES).optional(),
  verification: z.enum(VERIFICATION_STATUSES).optional(),
  q: textParam.optional(),
});

// ---------- Change history ----------

export const adminAuditQuery = z.strictObject({
  ...pagingShape(),
  entity: z.enum(["user", "destination", "attraction", "activity", "protected-area", "route-leg", "risk-profile", "festival", "audit-log"]).optional(),
  action: z.enum(["create", "update", "delete", "status", "verify"]).optional(),
  entityId: text(80).optional(),
  actor: objectIdParam.optional(),
  q: textParam.optional(),
});

export const aiUsageQuery = z.strictObject({ days: intParam({ min: 1, max: 90, label: "days" }).optional().default(30) });

/** The export takes the same filters as the list, without paging. */
export const adminAuditExportQuery = z.strictObject({
  entity: adminAuditQuery.shape.entity,
  action: adminAuditQuery.shape.action,
  entityId: adminAuditQuery.shape.entityId,
  actor: adminAuditQuery.shape.actor,
  q: adminAuditQuery.shape.q,
});

// ---------- Festivals ----------

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.");

// The model (and utils/festivalRules.js) check the rules that link status, source and dates.
const festivalOccurrence = z.strictObject({
  year: z.number().int().min(2000).max(2100),
  label: text(80).optional(),
  scope: text(80).optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  status: z.enum(FESTIVAL_DATE_STATUSES),
  sourceName: text(160).optional(),
  sourceUrl: text(500).optional(),
  checkedOn: isoDate.optional(),
  reviewState: z.enum(FESTIVAL_REVIEW_STATES).optional(),
  reviewedOn: isoDate.optional(),
  note: text(300).optional(),
});

const festivalShape = {
  name: required(80, 2),
  nameNe: text(100).optional(),
  usualTiming: required(120, 3),
  months: z.array(z.number().int().min(1).max(12)).min(1).max(12),
  blurb: required(400, 20),
  tip: text(200).optional(),
  places: z.array(slugText).max(8),
  occurrences: z.array(festivalOccurrence).max(40),
  status: z.enum(RECORD_STATUSES),
};

export const createFestivalBody = z.strictObject({
  slug: slugText.optional(),
  ...festivalShape,
  places: festivalShape.places.optional(),
  occurrences: festivalShape.occurrences.optional(),
  status: festivalShape.status.optional(),
});
export const updateFestivalBody = nonEmpty(z.strictObject(festivalShape).partial());

export const adminFestivalsQuery = z.strictObject({
  ...pagingShape(),
  status: z.enum(RECORD_STATUSES).optional(),
  q: textParam.optional(),
});
