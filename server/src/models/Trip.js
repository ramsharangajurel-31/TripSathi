import mongoose from "mongoose";

import { INTERESTS, TIME_SLOTS } from "../constants.js";
import { getDurationDays, parseDate } from "../services/planner/dates.js";
import { START_LOCATIONS, TRIP_LIMITS } from "../services/planner/options.js";
import { schemaOptions, uniqueValues, whole } from "./shared.js";
import {
  SLUG,
  budgetSchema,
  daySchema,
  maxDays,
  metadataSchema,
  preferencesSchema,
  travelersSchema,
  tripDate,
  warningSchema,
} from "./tripParts.js";

const { Schema } = mongoose;

// The browser sees "userId" and "generationNotes" (the warning messages as
// plain strings), the same names the frontend already uses.
function tripOptions() {
  const options = schemaOptions();
  const base = options.toJSON.transform;

  options.toJSON.transform = (doc, ret) => {
    base(doc, ret);
    ret.userId = String(ret.user);
    delete ret.user;
    ret.generationNotes = (ret.warnings ?? []).map((warning) => warning.message);
    return ret;
  };
  return options;
}

const tripSchema = new Schema(
  {
    // The owner. It can never be changed after creation, and every query for
    // a trip includes it (see services/tripStore.service.js).
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    title: { type: String, required: [true, "A title is required."], trim: true, minlength: 3, maxlength: 100 },

    // Destinations are stored as slugs: they never change, so a trip keeps
    // pointing at the same place even if an admin hides it later.
    destinationIds: {
      type: [{ type: String, trim: true, maxlength: 80, match: [SLUG, "Destinations are identified by their slug."] }],
      required: [true, "Choose at least one destination."],
      default: undefined,
      validate: [
        {
          validator: (list) => list.length >= 1 && list.length <= TRIP_LIMITS.maxDestinations,
          message: `A trip needs 1 to ${TRIP_LIMITS.maxDestinations} destinations.`,
        },
        uniqueValues,
      ],
    },
    startingLocation: {
      type: String,
      enum: START_LOCATIONS.map((item) => item.value),
      required: [true, "Choose where the trip starts."],
    },
    departureDate: tripDate(),
    returnDate: tripDate(),
    travelers: { type: travelersSchema, required: true },
    budget: { type: budgetSchema, required: true },
    interests: {
      type: [{ type: String, enum: INTERESTS }],
      required: [true, "Choose at least one interest."],
      default: undefined,
      validate: [
        { validator: (list) => list.length >= 1, message: "Choose at least one interest." },
        uniqueValues,
      ],
    },
    preferences: { type: preferencesSchema, default: () => ({}) },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    notes: { type: String, trim: true, maxlength: 500, default: "" },

    // The current plan. Older states are kept as TripVersion snapshots.
    days: { type: [daySchema], default: [], validate: maxDays },

    warnings: { type: [warningSchema], default: [] },
    generationMetadata: { type: metadataSchema, default: undefined },
    origin: { type: String, enum: ["planner", "what-if"], default: "planner" },

    saved: { type: Boolean, default: false },
    // Raised on every change to the plan. Updates can say which version they
    // were based on, so two tabs cannot silently overwrite each other.
    version: { type: Number, default: 1, min: 1, validate: whole },
    editedAt: { type: Date },
  },
  tripOptions()
);

// Rules that involve several fields at once. They keep a stored itinerary
// consistent, so a bug in an edit can never save a broken one.
tripSchema.pre("validate", function () {
  const start = parseDate(this.departureDate);
  const end = parseDate(this.returnDate);

  if (this.departureDate && start === null) this.invalidate("departureDate", "Enter a real date.");
  if (this.returnDate && end === null) this.invalidate("returnDate", "Enter a real date.");

  if (start !== null && end !== null) {
    if (end < start) {
      this.invalidate("returnDate", "Return date must be on or after the departure date.");
    } else {
      const length = getDurationDays(this.departureDate, this.returnDate);

      if (length > TRIP_LIMITS.maxDays) {
        this.invalidate("returnDate", `A trip can be at most ${TRIP_LIMITS.maxDays} days long.`);
      } else if (this.days.length !== length) {
        this.invalidate("days", `The itinerary has ${this.days.length} days but the dates cover ${length}.`);
      }
    }
  }

  const allowed = new Set(this.destinationIds ?? []);
  const dayIds = new Set();
  const itemIds = new Set();

  this.days.forEach((day, index) => {
    if (day.dayNumber !== index + 1) {
      this.invalidate(`days.${index}.dayNumber`, `Day numbers must run 1, 2, 3 ... (expected ${index + 1}).`);
    }
    if (day.destinationId && !allowed.has(day.destinationId)) {
      this.invalidate(`days.${index}.destinationId`, "A day must belong to one of the trip's destinations.");
    }
    if (dayIds.has(day.id)) this.invalidate(`days.${index}.id`, "Day ids must be unique within a trip.");
    dayIds.add(day.id);

    for (const slot of TIME_SLOTS) {
      (day.slots?.[slot] ?? []).forEach((item, itemIndex) => {
        if (itemIds.has(item.id)) {
          this.invalidate(`days.${index}.slots.${slot}.${itemIndex}.id`, "Activity ids must be unique within a trip.");
        }
        itemIds.add(item.id);
      });
    }
  });
});

// The owner comes first in every index: nearly every query is "this user's trips".
tripSchema.index({ user: 1, createdAt: -1 });
tripSchema.index({ user: 1, saved: 1, createdAt: -1 });
tripSchema.index({ user: 1, departureDate: 1 });

export default mongoose.model("Trip", tripSchema);