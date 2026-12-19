import { Activity, Destination, ProtectedArea, RiskProfile, RouteLeg } from "../../models/index.js";
import { coordinatesFor } from "../weather/coordinates.js";
import { createCatalog } from "./catalog.js";

const byName = (a, b) => a.name.localeCompare(b.name) || String(a.id).localeCompare(String(b.id));

/**
 * Reads the visible catalog from the database: ACTIVE destinations, and the
 * ACTIVE activities that belong to them, the ACTIVE protected areas (entry fees) and the ACTIVE route legs. Anything hidden never reaches the
 * planner, so it can never end up in a plan.
 */
export async function loadCatalog() {
  const destinationDocs = await Destination.find({ status: "active" }).sort({ slug: 1 }).lean();
  const slugById = new Map(destinationDocs.map((doc) => [String(doc._id), doc.slug]));

  const activityDocs = await Activity.find({
    status: "active",
    destination: { $in: destinationDocs.map((doc) => doc._id) },
  }).lean();

  const areaDocs = await ProtectedArea.find({ status: "active" }).sort({ slug: 1 }).lean();

  const legDocs = await RouteLeg.find({ status: "active" }).lean();

  const riskDocs = await RiskProfile.find({ status: "active" }).lean();

  return createCatalog({
    riskProfiles: riskDocs.map((doc) => ({
      destination: doc.destination,
      remote: doc.remote,
      flightDependent: doc.flightDependent,
      closedMonths: doc.closedMonths ?? [],
      closedNote: doc.closedNote,
      hazards: (doc.hazards ?? []).map((item) => ({ type: item.type, months: item.months, severity: item.severity, note: item.note })),
      permits: (doc.permits ?? []).map((item) => ({ name: item.name, restricted: item.restricted, note: item.note })),
      verificationStatus: doc.verificationStatus,
    })),
    routeLegs: legDocs.map((doc) => ({
      from: doc.from,
      to: doc.to,
      mode: doc.mode,
      distanceKm: doc.distanceKm,
      hours: doc.hours,
      fare: doc.fare,
      verificationStatus: doc.verificationStatus,
      confidence: doc.confidence,
      method: doc.method,
    })),
    protectedAreas: areaDocs.map((doc) => ({
      slug: doc.slug,
      name: doc.name,
      category: doc.category,
      fees: doc.fees,
      childFreeBelowAge: doc.childFreeBelowAge,
      destinations: doc.destinations ?? [],
      verificationStatus: doc.verificationStatus,
      checkedOn: doc.checkedOn,
      sourceName: doc.dataSource?.name,
    })),
    destinations: destinationDocs.map((doc) => ({
      slug: doc.slug,
      name: doc.name,
      province: doc.province,
      tagline: doc.tagline,
      interests: doc.interests,
      bestSeason: doc.bestSeason,
      altitudeM: doc.altitudeM,
      recommendedDays: doc.recommendedDays,
      costPerDay: doc.costPerDay,
      fromKathmandu: doc.fromKathmandu,
      point: coordinatesFor(doc),
      verificationStatus: doc.verificationStatus,
    })),
    activities: activityDocs
      .map((doc) => ({
        id: String(doc._id),
        destination: slugById.get(String(doc.destination)),
        name: doc.name,
        description: doc.description,
        category: doc.category,
        durationHours: doc.durationHours,
        costPerPerson: doc.costPerPerson,
        intensity: doc.intensity,
        bestTime: doc.bestTime,
        seasonalAvailability: doc.seasonalAvailability ?? [],
        verificationStatus: doc.verificationStatus,
      }))
      .sort(byName),
  });
}