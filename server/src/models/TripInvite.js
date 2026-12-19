import mongoose from "mongoose";

import { INVITE_DAYS, MEMBER_ROLES } from "../constants.js";
import { schemaOptions } from "./shared.js";

const { Schema } = mongoose;

// An invitation to join a trip, kept against the invited EMAIL ADDRESS so it
// works whether or not that person has an account yet, and the answer to the
// owner is the same either way. Removed when accepted, declined, cancelled or
// after INVITE_DAYS days.
const tripInviteSchema = new Schema(
  {
    trip: { type: Schema.Types.ObjectId, ref: "Trip", required: true },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    role: { type: String, enum: MEMBER_ROLES, required: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Copied so the invited person can see what they are being invited to
    // without being able to open the trip.
    tripTitle: { type: String, trim: true, maxlength: 100, required: true },
    inviterName: { type: String, trim: true, maxlength: 80, required: true },
    expiresAt: { type: Date, required: true, default: () => new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000) },
  },
  schemaOptions()
);

tripInviteSchema.index({ trip: 1, email: 1 }, { unique: true });
tripInviteSchema.index({ email: 1 });
tripInviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("TripInvite", tripInviteSchema);
