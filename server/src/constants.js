// Value lists shared by the models and, later, the request validators. They
// match the lists in client/src/data so a value means the same on both sides.

export const CURRENCY = "NPR"; // every amount in the database is in Nepali rupees

export const INTERESTS = [
  "adventure",
  "nature",
  "culture",
  "historical",
  "food",
  "relaxation",
  "wildlife",
  "photography",
  "trekking",
  "religious",
];

export const PROVINCES = [
  "Koshi Province",
  "Madhesh Province",
  "Bagmati Province",
  "Gandaki Province",
  "Lumbini Province",
  "Karnali Province",
  "Sudurpashchim Province",
];

// What kind of place a destination mainly is, for browsing and filtering.
export const DESTINATION_CATEGORIES = [
  "Mountain & trekking",
  "Lake & water",
  "National park & wildlife",
  "Religious & pilgrimage",
  "Heritage & culture",
  "Adventure",
  "Village & local life",
  "Viewpoint & nature",
];

export const ATTRACTION_TYPES = [
  "Religious site",
  "Historical site",
  "Cultural",
  "Museum",
  "Nature",
  "Viewpoint",
  "Wildlife",
  "Adventure",
  "Trail / trek",
  "Other",
];

export const INTENSITIES = ["easy", "moderate", "challenging"];
export const TIME_SLOTS = ["morning", "afternoon", "evening"];
export const BUDGET_TIERS = ["budget", "standard", "premium"];
export const ACCOMMODATION_TYPES = ["homestay", "guesthouse", "hotel", "resort"];
export const TRANSPORT_TYPES = ["tourist-bus", "private-car", "flight"];
export const PACES = ["relaxed", "balanced", "packed"];

export const ROLES = ["user", "admin"];
export const ACCOUNT_STATUSES = ["active", "inactive"];
export const RECORD_STATUSES = ["active", "inactive"];

// A record is "estimated" until someone checks it against a real source.
export const VERIFICATION_STATUSES = ["estimated", "verified"];
export const DEFAULT_SOURCE_NAME = "TripSathi sample estimate";

// What kind of source a figure comes from, and how sure we are. Both are optional: a record
// without them is simply a sample estimate.
//   official            a government notice or published tariff
//   provider-confirmed  confirmed by the operator or provider
//   market-estimate     worked out from market prices
//   dynamic             changes often (weather, fares, road status)
export const SOURCE_TYPES = ["official", "provider-confirmed", "market-estimate", "dynamic"];
export const CONFIDENCE_LEVELS = ["low", "medium", "high"];

// A festival date: "official" = in a government notice, "calculated" = worked out
// from a published rule or almanac, "approximate" = may move, "unconfirmed" = no
// date yet (only the usual months are known).
export const FESTIVAL_DATE_STATUSES = ["official", "calculated", "approximate", "unconfirmed"];
// "pending" = entered but not yet checked against the source by an administrator.
export const FESTIVAL_REVIEW_STATES = ["pending", "approved"];

// Display names for the interest ids (used in suggestions and summaries).
export const INTEREST_LABELS = {
  adventure: "Adventure",
  nature: "Nature",
  culture: "Culture",
  historical: "Historical places",
  food: "Food",
  relaxation: "Relaxation",
  wildlife: "Wildlife",
  photography: "Photography",
  trekking: "Trekking",
  religious: "Religious tourism",
};

// Trip collaboration (Module 9).
export const MEMBER_ROLES = ["viewer", "editor"];
export const MAX_MEMBERS = 8;
export const MAX_PENDING_INVITES = 20;
export const MAX_COMMENTS_PER_TRIP = 200;
export const COMMENT_MAX_LENGTH = 500;
export const INVITE_DAYS = 30;

export const NOTIFICATION_TYPES = ["trip", "budget", "tip", "system", "reminder"];

// Where the frontend shows a trip. Notifications carry this link so the page
// can open the trip; it is the one place the server knows a frontend address.
export const tripLink = (tripId) => `/dashboard/trips/${tripId}`;