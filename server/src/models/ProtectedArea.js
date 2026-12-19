import mongoose from "mongoose";

import { RECORD_STATUSES } from "../constants.js";
import { addDataQuality, schemaOptions, whole } from "./shared.js";

const { Schema } = mongoose;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const fee = () => ({ type: Number, required: true, min: 0, max: 100_000, validate: whole });

/**
 * A national park, wildlife reserve, conservation area or hunting reserve
 * with its entry fee. Fees are rupees per person per entry.
 *
 * VAT is NOT included in the stored figures. Some sources add 13 % VAT for
 * foreign visitors; `vatNote` keeps that caveat visible. Until a person
 * checks a fee against the official office (or the Gazette) and records the
 * source and date, the record stays "estimated" (shown as awaiting
 * verification).
 */
const protectedAreaSchema = new Schema(
  {
    name: { type: String, required: [true, "Name is required."], trim: true, minlength: 2, maxlength: 80 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      immutable: true,
      maxlength: 80,
      match: [SLUG, "Slug can contain only lowercase letters, digits and single hyphens."],
    },
    category: { type: String, required: true, trim: true, maxlength: 40 },
    fees: {
      nepali: fee(),
      saarc: fee(),
      foreigner: fee(),
    },
    unit: { type: String, trim: true, maxlength: 60, default: "per person per entry" },
    childFreeBelowAge: { type: Number, min: 0, max: 18, default: 10, validate: whole },
    vatNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "Figures exclude VAT. Some sources add 13% VAT for foreign visitors; confirm before travel.",
    },
    sourceNote: { type: String, trim: true, maxlength: 400, default: "" },
    checkedOn: { type: String, match: [DATE, "Use the format YYYY-MM-DD."] },
    destinations: { type: [{ type: String, trim: true, lowercase: true, match: SLUG }], default: [] },
    status: { type: String, enum: RECORD_STATUSES, default: "active", required: true },
  },
  schemaOptions()
);

addDataQuality(protectedAreaSchema);

protectedAreaSchema.index({ slug: 1 }, { unique: true });
protectedAreaSchema.index({ status: 1, destinations: 1 });

export default mongoose.model("ProtectedArea", protectedAreaSchema);
