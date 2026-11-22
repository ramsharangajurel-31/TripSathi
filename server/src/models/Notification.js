import mongoose from "mongoose";

import { NOTIFICATION_TYPES, tripLink } from "../constants.js";
import { schemaOptions } from "./shared.js";

const { Schema } = mongoose;

// The browser sees the names the frontend already uses: "userId", "read",
// "tripId" and a ready-made "link". Internal fields never leave the server.
function notificationOptions() {
  const options = schemaOptions();
  const base = options.toJSON.transform;

  options.toJSON.transform = (doc, ret) => {
    base(doc, ret);
    ret.userId = String(ret.user);
    delete ret.user;
    ret.read = ret.isRead;
    delete ret.isRead;
    ret.tripId = ret.trip ? String(ret.trip) : null;
    ret.link = ret.trip ? tripLink(ret.tripId) : null;
    delete ret.trip;
    delete ret.dedupeKey;
    return ret;
  };
  return options;
}

const notificationSchema = new Schema(
  {
    // The owner. It can never be changed, and every query includes it.
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    type: { type: String, enum: NOTIFICATION_TYPES, default: "system", required: true },
    title: { type: String, required: [true, "A title is required."], trim: true, minlength: 3, maxlength: 140 },
    message: { type: String, required: [true, "A message is required."], trim: true, minlength: 1, maxlength: 400 },
    // The trip this is about, if any. Cleared (not deleted) when the trip is deleted.
    trip: { type: Schema.Types.ObjectId, ref: "Trip" },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    // Lets the server say "only one of these per user" (for example one
    // over-budget alert per trip). Never sent to clients.
    dedupeKey: { type: String, trim: true, maxlength: 100 },
  },
  notificationOptions()
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { user: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } }
);
notificationSchema.index({ trip: 1 });

export default mongoose.model("Notification", notificationSchema);