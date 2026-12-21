import Activity from "./Activity.js";
import AiUsage from "./AiUsage.js";
import Attraction from "./Attraction.js";
import AuditLog from "./AuditLog.js";
import Destination from "./Destination.js";
import Festival from "./Festival.js";
import Notification from "./Notification.js";
import ProtectedArea from "./ProtectedArea.js";
import RefreshToken from "./RefreshToken.js";
import RiskProfile from "./RiskProfile.js";
import RouteLeg from "./RouteLeg.js";
import Trip from "./Trip.js";
import TripComment from "./TripComment.js";
import TripInvite from "./TripInvite.js";
import TripVersion from "./TripVersion.js";
import User from "./User.js";

export { Activity, AiUsage, Attraction, AuditLog, Destination, Festival, Notification, ProtectedArea, RefreshToken, RiskProfile, RouteLeg, Trip, TripComment, TripInvite, TripVersion, User };

export const models = [
  User,
  RefreshToken,
  Destination,
  Festival,
  Attraction,
  Activity,
  AuditLog,
  AiUsage,
  ProtectedArea,
  RiskProfile,
  RouteLeg,
  Trip,
  TripVersion,
  TripInvite,
  TripComment,
  Notification,
];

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