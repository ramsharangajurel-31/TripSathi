// Looks up real coordinates (and, with --images, free-licence photos) for the
// nationwide catalog, and saves what it finds next to the catalog files.
//
//   npm run data:locations                 points for places that have none yet
//   npm run data:locations -- --images     also photos from Wikimedia Commons
//   npm run data:locations -- --only=koshi just one province file
//   npm run data:locations -- --force      look everything up again
//
// It needs internet access, so run it on your own computer. It writes
//   data/seed/national/locations.json   (and media.json with --images)
//   data/seed/national/lookup-report.txt
// and never touches the database. Review the report, then run
// `npm run seed:catalog`.
//
// Where the data comes from: Wikidata (coordinates, CC0) and Wikimedia
// Commons (photos, each with its own licence). Nothing is guessed:
//  - a point is kept only if it is in Nepal AND in the right part of the
//    country for the province;
//  - a match whose name equals the name we searched is "approved";
//  - any other match is saved as approved:false, for you to check and
//    switch on yourself (or delete);
//  - a place Wikidata does not know is simply left without a point, and
//    can be placed on the map by an administrator.
// Photos are used only under the licences CC0, public domain, CC BY and CC BY-SA.

import fs from "node:fs";

import {
  PROVINCE_BOXES,
  attractionKey,
  destinationKey,
  insideProvince,
  provinceFiles,
  readLocations,
  readMedia,
  readProvinceFile,
} from "./lib/nationalSeed.js";

const args = process.argv.slice(2);
const force = args.includes("--force");
const withImages = args.includes("--images");
const only = args.find((arg) => arg.startsWith("--only="))?.slice(7);

const DIR = new URL("../data/seed/national/", import.meta.url);
const WIKIDATA = "https://www.wikidata.org/w/api.php";
const COMMONS = "https://commons.wikimedia.org/w/api.php";
const NEPAL = "Q837";
const USER_AGENT = "TripSathi-student-project/1.0 (https://github.com/ramsharangajurel-31)";
const FREE_LICENCE = /^(CC0|CC BY(?!-N)|CC BY-SA|Public domain|PD)/i;
const NOT_FREE = /\b(NC|ND)\b|-NC|-ND/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(base, params) {
  const url = `${base}?${new URLSearchParams({ format: "json", ...params })}`;

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await sleep(300); // be polite to the services
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });

    if (response.status === 429 || response.status >= 500) {
      await sleep(2000 * attempt);
      continue;
    }
    if (!response.ok) throw new Error(`${base} answered ${response.status}`);
    return response.json();
  }
  throw new Error(`${base} is busy; try again later.`);
}

const claim = (entity, property) => entity.claims?.[property]?.[0]?.mainsnak?.datavalue?.value;

async function findPlace(term, province) {
  const search = await getJson(WIKIDATA, { action: "wbsearchentities", search: term, language: "en", limit: "7" });
  const ids = (search.search ?? []).map((item) => item.id);
  if (ids.length === 0) return null;

  const loaded = await getJson(WIKIDATA, {
    action: "wbgetentities",
    ids: ids.join("|"),
    props: "claims|labels|descriptions",
    languages: "en",
  });

  for (const id of ids) {
    const entity = loaded.entities?.[id];
    const point = entity && claim(entity, "P625");
    if (!point) continue;

    const description = entity.descriptions?.en?.value ?? "";
    const inNepal = claim(entity, "P17")?.id === NEPAL || /nepal/i.test(description);
    if (!inNepal || !insideProvince(province, point.latitude, point.longitude)) continue;

    const label = entity.labels?.en?.value ?? "";
    return {
      id,
      label,
      latitude: Math.round(point.latitude * 100000) / 100000,
      longitude: Math.round(point.longitude * 100000) / 100000,
      exact: label.trim().toLowerCase() === term.trim().toLowerCase(),
      image: claim(entity, "P18"),
    };
  }
  return null;
}

const plain = (html) => String(html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function findPhoto(fileName, name) {
  const answer = await getJson(COMMONS, {
    action: "query",
    titles: `File:${fileName}`,
    prop: "imageinfo",
    iiprop: "extmetadata|url",
  });
  const page = Object.values(answer.query?.pages ?? {})[0];
  const meta = page?.imageinfo?.[0]?.extmetadata;
  if (!meta) return null;

  const licence = plain(meta.LicenseShortName?.value);
  if (!FREE_LICENCE.test(licence) || NOT_FREE.test(licence)) return null;

  const author = plain(meta.Artist?.value) || "Unknown author";
  return {
    url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName.replace(/ /g, "_"))}?width=1280`,
    alt: `${name}, Nepal`,
    credit: `${author}, ${licence}, via Wikimedia Commons`.slice(0, 200),
    sourceUrl: page.imageinfo[0].descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileName)}`,
  };
}

const locations = readLocations();
const media = readMedia();
// Only what this run adds is saved, merged into the file as it is on disk at that moment,
// so a review made by hand while the script runs is never overwritten.
const addedLocations = new Set();
const addedMedia = new Set();
const report = [];
let looked = 0;

// Show each result as it happens, and always save the report, even if the run is stopped.
const note = (line) => {
  report.push(line);
  console.log(line);
};
const saveReport = () => fs.writeFileSync(new URL("lookup-report.txt", DIR), `${report.join("\n")}\n`);
process.on("SIGINT", () => {
  saveReport();
  console.log("\nStopped. Progress is saved: run the same command again to continue.");
  process.exit(130);
});
process.on("exit", (code) => {
  if (code !== 0 && code !== 130) console.log(`\nThe script ended early (exit code ${code}). Run the same command again to continue.`);
});
console.log(`Looking up places${withImages ? " and photos" : ""}. This takes a few minutes; stop with Ctrl+C and run again to continue.`);

for (const fileName of provinceFiles()) {
  if (only && !fileName.startsWith(only)) continue;

  const file = readProvinceFile(fileName);
  if (!PROVINCE_BOXES[file.province]) {
    note(`SKIPPED ${fileName}: unknown province "${file.province}"`);
    continue;
  }

  const items = [
    ...file.destinations.map((item) => ({ item, key: destinationKey(item) })),
    ...file.attractions.map((item) => ({ item, key: attractionKey(item) })),
  ];

  for (const { item, key } of items) {
    const needsPoint = (force || !locations[key]) && item.lookup;
    const needsPhoto = withImages && (force || !media[key]) && item.lookup;
    if (!needsPoint && !needsPhoto) continue;

    try {
      const place = await findPlace(item.lookup, file.province);
      looked += 1;

      if (!place) {
        note(`NOT FOUND   ${key}  (searched "${item.lookup}")`);
        continue;
      }

      if (needsPoint) {
        addedLocations.add(key);
        locations[key] = {
          latitude: place.latitude,
          longitude: place.longitude,
          approved: place.exact,
          matched: place.label,
          sourceUrl: `https://www.wikidata.org/wiki/${place.id}`,
        };
        note(
          `${place.exact ? "OK         " : "CHECK THIS "} ${key}  ->  "${place.label}" (${place.latitude}, ${place.longitude})  https://www.wikidata.org/wiki/${place.id}`
        );
      }

      if (needsPhoto && place.image && (place.exact || locations[key]?.approved)) {
        const photo = await findPhoto(place.image, item.name);
        if (photo) {
          addedMedia.add(key);
          media[key] = { ...photo, approved: true };
          note(`PHOTO       ${key}  ${photo.credit}`);
        } else {
          note(`NO FREE PHOTO ${key}`);
        }
      }
    } catch (error) {
      note(`ERROR       ${key}: ${error.message}`);
    }

    // Save as we go, so an interruption loses nothing.
    const latestLocations = readLocations();
    addedLocations.forEach((name) => (latestLocations[name] = locations[name]));
    fs.writeFileSync(new URL("locations.json", DIR), `${JSON.stringify(latestLocations, null, 2)}\n`);
    if (withImages) {
      const latestMedia = readMedia();
      addedMedia.forEach((name) => (latestMedia[name] = media[name]));
      fs.writeFileSync(new URL("media.json", DIR), `${JSON.stringify(latestMedia, null, 2)}\n`);
    }
  }
}

saveReport();
if (report.length === 0) console.log("Nothing to look up.");
console.log(`\nLooked up ${looked} place(s). Review data/seed/national/lookup-report.txt.`);
console.log('Lines marked "CHECK THIS" are saved with "approved": false in locations.json: open the Wikidata link, and set it to true only if it is the right place.');
