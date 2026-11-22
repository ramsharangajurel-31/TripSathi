import Activity from "./Activity.js";
import Attraction from "./Attraction.js";
import Destination from "./Destination.js";
import Notification from "./Notification.js";
import RefreshToken from "./RefreshToken.js";
import Trip from "./Trip.js";
import TripVersion from "./TripVersion.js";
import User from "./User.js";

export { Activity, Attraction, Destination, Notification, RefreshToken, Trip, TripVersion, User };

export const models = [User, RefreshToken, Destination, Attraction, Activity, Trip, TripVersion, Notification];

/**
 * Creates any missing indexes (never drops one). The server calls this at
 * start-up in development; in production run `npm run db:indexes` as a
 * deliberate deploy step instead.
 */
export async function ensureIndexes() {
  for (const model of models) {
    await model.createIndexes();
  }
}