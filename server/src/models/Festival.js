import mongoose from "mongoose";

import { FESTIVAL_DATE_STATUSES, FESTIVAL_REVIEW_STATES, RECORD_STATUSES } from "../constants.js";
import { slugify } from "../utils/slug.js";
import { checkOccurrence } from "../utils/festivalRules.js";
import { schemaOptions } from "./shared.js";

const { Schema } = mongoose;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const dateText = { type: String, trim: true, match: [DATE_ONLY, "Use the format YYYY-MM-DD."] };

/**
 * One dated occurrence of a festival, for one year ("Dashain 2026").
 *
 * Dates are DATE-ONLY text (YYYY-MM-DD, Gregorian, Nepal), never a timestamp,
 * so no time zone can move them. The rules that connect status, source and
 * dates live in utils/festivalRules.js.
 */
const occurrenceSchema = new Schema(
  {
    year: { type: Number, required: true },
    // What this date is: "Ghatasthapana", "Public holidays (Fulpati to Dwadashi)".
    label: { type: String, trim: true, maxlength: 80, default: "" },
    // Who it applies to: "National public holiday", "Kathmandu Valley only".
    scope: { type: String, trim: true, maxlength: 80, default: "" },
    startDate: dateText,
    endDate: dateText,
    status: { type: String, enum: FESTIVAL_DATE_STATUSES, required: true },
    sourceName: { type: String, trim: true, maxlength: 160 },
    sourceUrl: { type: String, trim: true, maxlength: 500 },
    // The day somebody read the source and wrote the date down.
    checkedOn: dateText,
    // "pending" until an administrator confirms it against the source.
    reviewState: { type: String, enum: FESTIVAL_REVIEW_STATES, default: "pending" },
    reviewedOn: dateText,
    note: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { _id: false }
);

/**
 * A festival worth planning a trip around. The usual MONTHS are always known;
 * exact dates exist only as `occurrences` that carry a status and a source.
 * Nothing here is ever invented: no occurrence means "check the date".
 */
const festivalSchema = new Schema(
  {
    name: { type: String, required: [true, "Festival name is required."], trim: true, minlength: 2, maxlength: 80 },
    nameNe: { type: String, trim: true, maxlength: 100 },
    slug: {
      type: String,
      required: [true, "Slug is required."],
      trim: true,
      lowercase: true,
      immutable: true,
      maxlength: 80,
      match: [SLUG, "Slug can contain only lowercase letters, digits and single hyphens."],
    },
    // "September or October (about 15 days)": shown when no dated occurrence exists.
    usualTiming: { type: String, required: [true, "Usual timing is required."], trim: true, minlength: 3, maxlength: 120 },
    // Calendar months, 1 = January, 12 = December.
    months: {
      type: [Number],
      required: true,
      default: undefined,
      validate: {
        validator: (list) =>
          Array.isArray(list) &&
          list.length >= 1 &&
          list.length <= 12 &&
          new Set(list).size === list.length &&
          list.every((month) => Number.isInteger(month) && month >= 1 && month <= 12),
        message: "Months must be 1 to 12 with no repeats (at least one).",
      },
    },
    blurb: { type: String, required: [true, "Description is required."], trim: true, minlength: 20, maxlength: 400 },
    tip: { type: String, trim: true, maxlength: 200 },
    // Destination slugs; the first one that exists is used by "Plan around this".
    places: {
      type: [{ type: String, trim: true, lowercase: true, match: [SLUG, "Places must be destination slugs."] }],
      default: [],
      validate: { validator: (list) => list.length <= 8, message: "A festival can list at most 8 places." },
    },
    occurrences: {
      type: [occurrenceSchema],
      default: [],
      validate: { validator: (list) => list.length <= 40, message: "A festival can have at most 40 dated occurrences." },
    },
    status: { type: String, enum: RECORD_STATUSES, default: "active", required: true },
  },
  schemaOptions()
);

festivalSchema.pre("validate", function () {
  if (!this.slug && this.name) this.slug = slugify(this.name);

  const seen = new Set();
  this.occurrences.forEach((occurrence, index) => {
    for (const { field, message } of checkOccurrence(occurrence.toObject())) {
      this.invalidate(`occurrences.${index}.${field}`, message);
    }
    const key = `${occurrence.year}|${occurrence.label}|${occurrence.startDate ?? ""}`;
    if (seen.has(key)) this.invalidate(`occurrences.${index}.label`, "This dated occurrence is already listed.");
    seen.add(key);
  });
});

festivalSchema.index({ slug: 1 }, { unique: true });
festivalSchema.index({ status: 1 });

export default mongoose.model("Festival", festivalSchema);
