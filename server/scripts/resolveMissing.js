// A second lookup pass for places the first pass could not find.
//
//   npm run data:missing                 try every place that has no point yet
//   npm run data:missing -- --only=koshi just one province file
//
// For each place with no saved point it tries, in order:
//   1. Wikidata again, under other names and spellings (see lib/lookupTerms.js);
//   2. OpenStreetMap's search (Nominatim), restricted to Nepal.
// Every point found here is saved as "approved": false, with a link to where it
// came from. Nothing reaches the database until you (or I, from the report) check
// the link and switch it on. A point outside the province is always thrown away.
//
// Run it on your own computer (it needs internet). It saves each find as it
// goes, merged into locations.json as it is on disk, so approvals you make
// while it runs are never lost. It never touches the database.

import fs from "node:fs";

import { alternativeTerms, nominatimQuery } from "./lib/lookupTerms.js";
import {
  PROVINCE_BOXES,
  attractionKey,
  destinationKey,
  insideProvince,
  provinceFiles,
  readLocations,
  readProvinceFile,
} from "./lib/nationalSeed.js";

const args = process.argv.slice(2);
const only = args.find((arg) => arg.startsWith("--only="))?.slice(7);

const DIR = new URL("../data/seed/national/", import.meta.url);
const WIKIDATA = "https://www.wikidata.org/w/api.php";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const NEPAL = "Q837";
const USER_AGENT = "TripSathi-student-project/1.0 (https://github.com/ramsharangajurel-31)";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(base, params, pause) {
  const url = `${base}?${new URLSearchParams(params)}`;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await sleep(pause);
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (response.status === 429 || response.status >= 500) {
      await sleep(2500 * attempt);
      continue;
    }
    if (!response.ok) throw new Error(`${base} answered ${response.status}`);
    return response.json();
  }
  throw new Error(`${base} is busy; try again later.`);
}

const claim = (entity, property) => entity.claims?.[property]?.[0]?.mainsnak?.datavalue?.value;
const round5 = (value) => Math.round(value * 100000) / 100000;

async function fromWikidata(term, province) {
  const search = await getJson(WIKIDATA, { format: "json", action: "wbsearchentities", search: term, language: "en", limit: "5" }, 300);
  const ids = (search.search ?? []).map((item) => item.id);
  if (ids.length === 0) return null;

  const loaded = await getJson(
    WIKIDATA,
    { format: "json", action: "wbgetentities", ids: ids.join("|"), props: "claims|labels|descriptions", languages: "en" },
    300
  );

  for (const id of ids) {
    const entity = loaded.entities?.[id];
    const point = entity && claim(entity, "P625");
    if (!point) continue;
    const inNepal = claim(entity, "P17")?.id === NEPAL || /nepal/i.test(entity.descriptions?.en?.value ?? "");
    if (!inNepal || !insideProvince(province, point.latitude, point.longitude)) continue;

    return {
      latitude: round5(point.latitude),
      longitude: round5(point.longitude),
      matched: entity.labels?.en?.value ?? term,
      sourceUrl: `https://www.wikidata.org/wiki/${id}`,
    };
  }
  return null;
}

async function fromOpenStreetMap(name, district, province) {
  const results = await getJson(
    NOMINATIM,
    { format: "jsonv2", q: nominatimQuery(name, district), countrycodes: "np", limit: "5", "accept-language": "en" },
    1200 // OpenStreetMap asks for at most one request a second
  );

  for (const item of results) {
    const latitude = Number(item.lat);
    const longitude = Number(item.lon);
    if (!insideProvince(province, latitude, longitude)) continue;
    return {
      latitude: round5(latitude),
      longitude: round5(longitude),
      matched: String(item.display_name ?? name).slice(0, 120),
      sourceUrl: `https://www.openstreetmap.org/${item.osm_type}/${item.osm_id}`,
    };
  }
  return null;
}

const known = readLocations();
const added = {};
const report = [];

const note = (line) => {
  report.push(line);
  console.log(line);
};

const save = () => {
  const latest = readLocations();
  Object.assign(latest, added);
  fs.writeFileSync(new URL("locations.json", DIR), `${JSON.stringify(latest, null, 2)}\n`);
  fs.writeFileSync(new URL("lookup-report-missing.txt", DIR), `${report.join("\n")}\n`);
};

process.on("SIGINT", () => {
  save();
  console.log("\nStopped. Progress is saved: run the same command again to continue.");
  process.exit(130);
});

console.log("Second lookup pass. This takes several minutes; stop with Ctrl+C and run again to continue.");

let tried = 0;
let found = 0;

for (const fileName of provinceFiles()) {
  if (only && !fileName.startsWith(only)) continue;
  const file = readProvinceFile(fileName);
  if (!file.province || !PROVINCE_BOXES[file.province]) continue;

  const items = [
    ...file.destinations.map((item) => ({ item, key: destinationKey(item), district: item.district ?? "" })),
    ...file.attractions.map((item) => ({ item, key: attractionKey(item), district: "" })),
  ];

  for (const { item, key, district } of items) {
    // Only places the first pass looked for and did not find.
    if (!item.lookup || known[key] || added[key]) continue;
    tried += 1;

    try {
      let place = null;
      let how = "";

      for (const term of alternativeTerms(item.lookup, item.name)) {
        place = await fromWikidata(term, file.province);
        if (place) {
          how = `Wikidata, as "${term}"`;
          break;
        }
      }

      if (!place) {
        place = await fromOpenStreetMap(item.name, district, file.province);
        if (place) how = "OpenStreetMap search";
      }

      if (!place) {
        note(`STILL NOT FOUND  ${key}`);
      } else {
        found += 1;
        added[key] = { ...place, approved: false, from: how };
        note(`CHECK THIS  ${key}  ->  "${place.matched}" (${place.latitude}, ${place.longitude})  via ${how}  ${place.sourceUrl}`);
      }
    } catch (error) {
      note(`ERROR       ${key}: ${error.message}`);
    }

    save();
  }
}

save();
console.log(`\nTried ${tried} place(s), found ${found} possible point(s). Review data/seed/national/lookup-report-missing.txt.`);
console.log('Every find is saved with "approved": false. Send the report to be checked, or open each link and set "approved" to true yourself.');
