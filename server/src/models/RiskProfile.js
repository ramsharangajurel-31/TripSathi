import mongoose from "mongoose";

import { RECORD_STATUSES } from "../constants.js";
import { HAZARD_TYPES, SEVERITY_ORDER } from "../services/planner/risk/constants.js";
import { addDataQuality, schemaOptions } from "./shared.js";

const { Schema } = mongoose;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const monthList = (message) => ({
  type: [Number],
  default: [],
  validate: {
    validator: (list) => list.length <= 12 && list.every((month) => Number.isInteger(month) && month >= 1 && month <= 12),
    message,
  },
});

const hazardSchema = new Schema(
  {
    type: { type: String, enum: HAZARD_TYPES, required: true },
    months: { ...monthList("Months must be whole numbers from 1 to 12."), required: true },
    severity: { type: String, enum: SEVERITY_ORDER.filter((item) => item !== "info"), required: true },
    note: { type: String, required: true, trim: true, minlength: 5, maxlength: 240 },
  },
  { _id: false }
);

const permitSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    restricted: { type: Boolean, default: false },
    note: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { _id: false }
);

/**
 * What can make a trip to one destination harder: hazards by month, months
 * when it is closed, whether it depends on flights, and permits to arrange.
 *
 * Everything here is a PLANNING NOTE, not a live advisory. Draft profiles are
 * written from general knowledge and stay "estimated" until a person checks
 * them against a named source and records it.
 */
const riskProfileSchema = new Schema(
  {
    destination: {
      type: String,
      required: [true, "Destination is required."],
      trim: true,
      lowercase: true,
      immutable: true,
      maxlength: 80,
      match: [SLUG, "Destination must be a destination slug."],
    },
    remote: { type: Boolean, default: false },
    flightDependent: { type: Boolean, default: false },
    closedMonths: monthList("Closed months must be whole numbers from 1 to 12."),
    closedNote: { type: String, trim: true, maxlength: 160, default: "" },
    hazards: {
      type: [hazardSchema],
      default: [],
      validate: { validator: (list) => list.length <= 12, message: "A profile can have at most 12 hazards." },
    },
    permits: {
      type: [permitSchema],
      default: [],
      validate: { validator: (list) => list.length <= 6, message: "A profile can have at most 6 permits." },
    },
    note: { type: String, trim: true, maxlength: 400, default: "" },
    status: { type: String, enum: RECORD_STATUSES, default: "active", required: true },
  },
  schemaOptions()
);

addDataQuality(riskProfileSchema);

riskProfileSchema.index({ destination: 1 }, { unique: true });
riskProfileSchema.index({ status: 1 });

export default mongoose.model("RiskProfile", riskProfileSchema);
