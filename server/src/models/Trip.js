import mongoose from "mongoose";

import { INTERESTS, MAX_MEMBERS, MEMBER_ROLES, TIME_SLOTS } from "../constants.js";
import { getDurationDays, parseDate } from "../services/planner/dates.js";
import { EXPENSE_KEYS, MAX_EXPENSES, MAX_EXPENSE_AMOUNT } from "../services/expenseSummary.js";
import { CHECKLIST_GROUPS, MAX_CHECKLIST_ITEMS } from "../services/checklistBuilder.js";
import { TRIP_LIMITS } from "../services/planner/options.js";
import { CONFIRMATION_KEYS } from "../services/readiness.js";
import { schemaOptions, uniqueValues, whole } from "./shared.js";
import {
  SLUG,
  budgetSchema,
  daySchema,
  maxDays,
  metadataSchema,
  parkFeeSchema,
  preferencesSchema,
  travelersSchema,
  tripDate,
  warningSchema,
} from "./tripParts.js";

const { Schema } = mongoose;

// A place name (letters, digits, spaces and . \' ( ) & -) or a "geo:lat,lng" position.
const START_PATTERN = /^(geo:-?\d{1,2}(\.\d{1,6})?,-?\d{1,3}(\.\d{1,6})?|[\p{L}\p{N}][\p{L}\p{N} .'’()&-]{1,39})$/u;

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
    // A listed city or destination name, or a position ("geo:27.7172,85.3240").
    // The planner checks the name against the catalog; this only keeps the text sane.
    startingLocation: {
      type: String,
      trim: true,
      match: [START_PATTERN, "Choose where the trip starts."],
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
    parkFees: { type: [parkFeeSchema], default: [] },

    warnings: { type: [warningSchema], default: [] },
    generationMetadata: { type: metadataSchema, default: undefined },
    origin: { type: String, enum: ["planner", "what-if"], default: "planner" },

    saved: { type: Boolean, default: false },
    // Packing and to-do list. Not part of the plan: never in the trip object,
    // read and changed only through /trips/:id/checklist. Undefined until first opened.
    checklist: {
      type: [
        new Schema(
          {
            id: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
            group: { type: String, required: true, enum: CHECKLIST_GROUPS },
            label: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
            done: { type: Boolean, default: false },
            custom: { type: Boolean, default: false },
          },
          { _id: false }
        ),
      ],
      default: undefined,
      select: false,
      validate: { validator: (list) => list.length <= MAX_CHECKLIST_ITEMS, message: "The checklist is too long." },
    },
    // What the traveller really spent. Not part of the plan: never in the trip
    // object, read and changed only through /trips/:id/expenses.
    expenses: {
      type: [
        new Schema(
          {
            id: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
            date: tripDate(),
            category: { type: String, required: true, enum: EXPENSE_KEYS },
            amount: { type: Number, required: true, min: 1, max: MAX_EXPENSE_AMOUNT, validate: whole },
            note: { type: String, trim: true, maxlength: 80, default: "" },
          },
          { _id: false }
        ),
      ],
      default: undefined,
      select: false,
      validate: { validator: (list) => list.length <= MAX_EXPENSES, message: "Too many expenses." },
    },
    // What the traveller says is done (see services/readiness.js). Not checked by us.
    // Not part of the plan: read and changed only through /trips/:id/readiness.
    readinessConfirmed: {
      type: [{ type: String, enum: CONFIRMATION_KEYS }],
      default: undefined,
      select: false,
    },
    // Reminders already sent for this trip (for example "depart-3"), so each is sent once.
    remindersSent: { type: [{ type: String, trim: true, maxlength: 40 }], default: undefined, select: false },
    // People the owner shared the trip with (Module 9). Never in the trip object:
    // read and changed only through /trips/:id/members. The owner is not listed here.
    members: {
      type: [
        new Schema(
          {
            user: { type: Schema.Types.ObjectId, ref: "User", required: true },
            role: { type: String, enum: MEMBER_ROLES, required: true },
            addedAt: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: undefined,
      select: false,
      validate: [
        { validator: (list) => !list || list.length <= MAX_MEMBERS, message: `A trip can have at most ${MAX_MEMBERS} members.` },
        { validator: (list) => !list || new Set(list.map((member) => String(member.user))).size === list.length, message: "Each person can be a member only once." },
      ],
    },
    // Read-only sharing. A random token in a link; removing it ends the sharing.
    // Never in the trip object: read and changed only through /trips/:id/share.
    shareToken: { type: String, select: false, match: /^[A-Za-z0-9_-]{32}$/ },
    sharedAt: { type: Date, select: false },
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
tripSchema.index({ shareToken: 1 }, { unique: true, partialFilterExpression: { shareToken: { $type: "string" } } });

export default mongoose.model("Trip", tripSchema);