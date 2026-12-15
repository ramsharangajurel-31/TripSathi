// Reads the nationwide catalog files in data/seed/national/ and turns them
// into full records for the database.
//
//   <province>.json   written by hand: short records, no coordinates
//   locations.json    written by `npm run data:locations`: points looked up on Wikidata
//   media.json        written by `npm run data:locations -- --images`: Wikimedia Commons photos
//
// Everything here is an ESTIMATE until someone checks it. Costs come from the
// four levels below, which are based on the sample figures already in the
// catalog. Only coordinates and photos that a lookup has APPROVED are added.

import fs from "node:fs";

import { slugify } from "../../src/utils/slug.js";

const DIR = new URL("../../data/seed/national/", import.meta.url);
const SIDECARS = new Set(["locations.json", "media.json"]);

export const SOURCE_NAME = "TripSathi editorial estimate";

// Estimated cost for ONE traveller for ONE day, in NPR: { stay, food, localTransport }.
// 1 = remote village, 2 = ordinary town, 3 = tourist town, 4 = high-cost remote trek.
export const COST_LEVELS = {
  1: {
    budget: { stay: 800, food: 600, localTransport: 300 },
    standard: { stay: 2000, food: 1200, localTransport: 700 },
    premium: { stay: 5000, food: 2500, localTransport: 1500 },
  },
  2: {
    budget: { stay: 900, food: 700, localTransport: 250 },
    standard: { stay: 2500, food: 1400, localTransport: 600 },
    premium: { stay: 6500, food: 3000, localTransport: 1500 },
  },
  3: {
    budget: { stay: 1000, food: 800, localTransport: 300 },
    standard: { stay: 2800, food: 1600, localTransport: 700 },
    premium: { stay: 8000, food: 3500, localTransport: 1800 },
  },
  4: {
    budget: { stay: 1000, food: 1500, localTransport: 600 },
    standard: { stay: 3000, food: 2500, localTransport: 1200 },
    premium: { stay: 9000, food: 4500, localTransport: 2500 },
  },
};

// A rough box around each province, generous on every side. It is only a
// plausibility check on a looked-up point (is it in the right part of Nepal?),
// not a boundary.
export const PROVINCE_BOXES = {
  "Koshi Province": { lat: [26.2, 28.3], lng: [85.9, 88.3] },
  "Madhesh Province": { lat: [26.3, 27.5], lng: [84.4, 87.2] },
  "Bagmati Province": { lat: [26.8, 28.5], lng: [84.0, 86.5] },
  "Gandaki Province": { lat: [27.3, 29.5], lng: [83.0, 85.2] },
  "Lumbini Province": { lat: [27.0, 28.9], lng: [81.2, 84.4] },
  "Karnali Province": { lat: [28.1, 30.6], lng: [80.9, 83.9] },
  "Sudurpashchim Province": { lat: [27.9, 30.5], lng: [80.0, 82.0] },
};

export const insideProvince = (province, latitude, longitude) => {
  const box = PROVINCE_BOXES[province];
  return Boolean(
    box && latitude >= box.lat[0] && latitude <= box.lat[1] && longitude >= box.lng[0] && longitude <= box.lng[1]
  );
};

const readJson = (name, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(new URL(name, DIR), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw new Error(`${name}: ${error.message}`);
  }
};

/** The file names of the province files, e.g. ["koshi.json"]. */
export const provinceFiles = () =>
  fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((name) => name.endsWith(".json") && !SIDECARS.has(name)).sort() : [];

export const readProvinceFile = (name) => readJson(name, { destinations: [], attractions: [] });
export const readLocations = () => readJson("locations.json", {});
export const readMedia = () => readJson("media.json", {});

/** The key a looked-up point or photo is stored under. */
export const destinationKey = (destination) => destination.slug;
export const attractionKey = (attraction) => `${attraction.destination}/${slugify(attraction.name)}`;

function withLookups(record, key, locations, media) {
  const result = {};

  const found = locations[key];
  if (found?.approved && Number.isFinite(found.latitude) && Number.isFinite(found.longitude)) {
    result.location = { type: "Point", coordinates: [found.longitude, found.latitude] };
    // The point's real source: Wikidata, or OpenStreetMap contributors (from the second lookup pass).
    const origin = /openstreetmap\.org/.test(found.sourceUrl ?? "") ? "OpenStreetMap contributors" : "Wikidata";
    result.dataSource = {
      name: `${origin} (location); ${SOURCE_NAME} (other details)`,
      url: found.sourceUrl,
    };
  }

  const photo = media[key];
  if (photo?.approved && photo.url) {
    result.images = [{ url: photo.url, alt: photo.alt || record.name, credit: photo.credit || "" }];
  }

  return result;
}

function expandDestination(raw, province, locations, media) {
  const { costLevel, access, lookup, ...rest } = raw;
  void lookup; // only used by the lookup script

  return {
    ...rest,
    province,
    costPerDay: COST_LEVELS[costLevel],
    fromKathmandu: access,
    dataSource: { name: SOURCE_NAME },
    verificationStatus: "estimated",
    ...withLookups(raw, destinationKey(raw), locations, media),
  };
}

function expandAttraction(raw, locations, media) {
  const { lookup, ...rest } = raw;
  void lookup;

  return {
    ...rest,
    dataSource: { name: SOURCE_NAME },
    verificationStatus: "estimated",
    ...withLookups(raw, attractionKey(raw), locations, media),
  };
}

/** Every national record, ready for the database: { destinations, attractions }. */
export function loadNationalCatalog() {
  const locations = readLocations();
  const media = readMedia();
  const destinations = [];
  const attractions = [];

  for (const name of provinceFiles()) {
    const file = readProvinceFile(name);
    // Only province files have a province and both lists: anything else in the folder is ignored.
    if (!file.province || !Array.isArray(file.destinations) || !Array.isArray(file.attractions)) continue;
    file.destinations.forEach((item) => destinations.push(expandDestination(item, file.province, locations, media)));
    file.attractions.forEach((item) => attractions.push(expandAttraction(item, locations, media)));
  }

  return { destinations, attractions };
}
