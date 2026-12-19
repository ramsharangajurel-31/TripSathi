import mongoose from "mongoose";

import { schemaOptions, whole } from "./shared.js";
import { budgetSchema, daySchema, maxDays, travelersSchema, tripDate } from "./tripParts.js";

const { Schema } = mongoose;

// The parts of a trip that editing can change. Restoring a version puts
// these back.
const snapshotSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    departureDate: tripDate(),
    returnDate: tripDate(),
    travelers: { type: travelersSchema, required: true },
    budget: { type: budgetSchema, required: true },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    days: { type: [daySchema], default: [], validate: maxDays },
  },
  { _id: false }
);

const tripVersionSchema = new Schema(
  {
    trip: { type: Schema.Types.ObjectId, ref: "Trip", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    version: { type: Number, required: true, min: 1, validate: whole },
    // Who made this version (a member may edit the owner's trip).
    editedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reason: { type: String, enum: ["created", "edited", "regenerated", "restored"], required: true },
    snapshot: { type: snapshotSchema, required: true },
  },
  schemaOptions()
);

// One snapshot per version number of a trip.
tripVersionSchema.index({ trip: 1, version: -1 }, { unique: true });
tripVersionSchema.index({ user: 1 });

export default mongoose.model("TripVersion", tripVersionSchema);