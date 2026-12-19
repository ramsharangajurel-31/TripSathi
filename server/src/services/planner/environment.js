// ==========================================================================
// TripSathi planner – indicative transport emissions
//
// A rough estimate of the greenhouse gases (kg CO2e) from the travel legs
// between places. It is NOT a carbon footprint: it ignores local taxis, hotel
// and food, and the factors are UK Government figures used as a stand-in,
// because Nepal-specific factors are not available to us. Nepali buses,
// jeeps and aircraft will differ.
//
// Factors (UK Government / Defra greenhouse gas conversion factors, 2024 edition):
//   average coach           0.02717 kg CO2e per passenger-km
//   average car (petrol)    0.1645 and (diesel) 0.16984 kg CO2e per vehicle-km: 0.17 used
//   domestic flight         0.27257 kg CO2e per passenger-km (includes the
//                           radiative-forcing uplift for high-altitude effects)
// ==========================================================================

import { getHeadcount } from "./costs.js";
import { ACCESS_RULES } from "./options.js";
import { getLegsByDay } from "./whatIf.js";

export const EMISSION_FACTORS = Object.freeze({
  coachPerPassengerKm: 0.02717,
  carPerVehicleKm: 0.17,
  flightPerPassengerKm: 0.27257,
  carSeats: 4, // people per car or jeep before a second vehicle is needed
});

export const EMISSIONS_NOTE =
  "Indicative only: travel between places, using UK Government emission factors as a stand-in (Nepali vehicles and aircraft differ). Local taxis, stays and food are not counted. Flight distances are estimated from the road distance.";

const round1 = (value) => Math.round(value * 10) / 10;

/** kg CO2e for one leg segment, for `people` travellers. */
export function segmentKg(segment, people) {
  const km = segment.distanceKm;
  if (!(km > 0) || people <= 0) return 0;

  if (segment.mode === "flight") return (km / ACCESS_RULES.roadFactor) * people * EMISSION_FACTORS.flightPerPassengerKm;
  if (segment.mode === "private-car") return km * Math.ceil(people / EMISSION_FACTORS.carSeats) * EMISSION_FACTORS.carPerVehicleKm;
  return km * people * EMISSION_FACTORS.coachPerPassengerKm; // tourist bus
}

/** { kgCO2e, perPerson, legs[], note } for a trip's travel between places. */
export function estimateEmissions(catalog, trip) {
  const people = getHeadcount(trip);
  const transport = trip.preferences?.transport || "tourist-bus";
  const byDay = getLegsByDay(catalog, trip, transport);

  const legs = [];
  for (const day of trip.days || []) {
    const entry = byDay[day.id];
    for (const leg of [entry?.legIn, entry?.legOut]) {
      for (const segment of leg?.segments || []) {
        const kg = segmentKg(segment, people);
        legs.push({ from: segment.from, to: segment.to, mode: segment.mode, distanceKm: segment.distanceKm, kgCO2e: round1(kg) });
      }
    }
  }

  const total = legs.reduce((sum, leg) => sum + leg.kgCO2e, 0);
  return { kgCO2e: round1(total), perPerson: people > 0 ? round1(total / people) : 0, legs, note: EMISSIONS_NOTE };
}
