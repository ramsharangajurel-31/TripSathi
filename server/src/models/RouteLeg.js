import mongoose from "mongoose";

import { RECORD_STATUSES } from "../constants.js";
import { addDataQuality, schemaOptions, whole } from "./shared.js";

const { Schema } = mongoose;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ROUTE_MODES = ["road", "flight"];
export const ROUTE_CONFIDENCE = ["low", "medium", "high"];
export const ROUTE_METHODS = ["seed-estimate", "osrm", "manual"];

/**
 * Travel between two destinations by one mode. The pair is stored once, with
 * the two slugs in alphabetical order (the same rule FLIGHT_ROUTES uses), so
 * A to B and B to A are the same record.
 *
 *  road:   distanceKm. Time and cost come from the planner's speed and rate
 *          for the traveller's transport choice.
 *  flight: fare (rupees per person, one way) and hours (including any road
 *          transfer). distanceKm is the road distance when known, else 0.
 *
 * Like every catalog record it is "estimated" until a person checks it
 * against a named source on a recorded date.
 */
const routeLegSchema = new Schema(
  {
    from: { type: String, required: true, trim: true, lowercase: true, immutable: true, maxlength: 80, match: SLUG },
    to: { type: String, required: true, trim: true, lowercase: true, immutable: true, maxlength: 80, match: SLUG },
    mode: { type: String, enum: ROUTE_MODES, required: true, immutable: true },
    distanceKm: { type: Number, required: true, min: 0, max: 2000 },
    hours: { type: Number, min: 0, max: 48 },
    fare: { type: Number, min: 0, max: 200_000, validate: whole },
    durationMinutes: { type: Number, min: 0, max: 3000, validate: whole },
    confidence: { type: String, enum: ROUTE_CONFIDENCE, default: "low", required: true },
    method: { type: String, enum: ROUTE_METHODS, default: "seed-estimate", required: true },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    status: { type: String, enum: RECORD_STATUSES, default: "active", required: true },
  },
  schemaOptions()
);

addDataQuality(routeLegSchema);

routeLegSchema.pre("validate", function () {
  if (this.from && this.to) {
    if (this.from === this.to) this.invalidate("to", "A route needs two different places.");
    else if (this.from > this.to) this.invalidate("from", "Store the pair in alphabetical order (from before to).");
  }
  if (this.mode === "flight") {
    if (this.fare === undefined || this.fare === null) this.invalidate("fare", "A flight needs a fare.");
    if (this.hours === undefined || this.hours === null) this.invalidate("hours", "A flight needs its total hours.");
  }
});

routeLegSchema.index({ from: 1, to: 1, mode: 1 }, { unique: true });
routeLegSchema.index({ to: 1 });
routeLegSchema.index({ status: 1, mode: 1 });

export default mongoose.model("RouteLeg", routeLegSchema);
