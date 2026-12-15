// Finds free-licence photos on Wikimedia Commons for destinations that have none:
//
//   npm run data:photos                 destinations without a photo
//   npm run data:photos -- --attractions   attractions too
//   npm run data:photos -- --only=gandaki  one province file
//
// Needs internet, so run it on your own computer. It writes
//   data/seed/national/media.json    (new entries with "approved": false)
//   data/seed/national/photo-report.txt
// and never touches the database. A photo is saved for REVIEW only: open the
// link in the report, and if it really shows the place, set "approved" to true
// in media.json. Then run `npm run seed:catalog -- --update`.
//
// Only the licences CC0, public domain, CC BY and CC BY-SA are accepted, and each
// photo keeps its author and licence as the credit.

import fs from "node:fs";

import { MIN_WIDTH, isFreeLicence, isPlausible } from "./lib/photoSearch.js";
import { attractionKey, destinationKey, provinceFiles, readMedia, readProvinceFile } from "./lib/nationalSeed.js";

const args = process.argv.slice(2);
const withAttractions = args.includes("--attractions");
const only = args.find((arg) => arg.startsWith("--only="))?.slice(7);

const DIR = new URL("../data/seed/national/", import.meta.url);
const COMMONS = "https://commons.wikimedia.org/w/api.php";
const USER_AGENT = "TripSathi-student-project/1.0 (https://github.com/ramsharangajurel-31)";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (html) => String(html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function commons(params) {
  const url = `${COMMONS}?${new URLSearchParams({ format: "json", ...params })}`;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await sleep(400);
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (response.ok) return response.json();
    if (response.status !== 429 && response.status < 500) throw new Error(`Commons answered ${response.status}`);
    await sleep(attempt * 2500);
  }
  throw new Error("Commons did not answer");
}

async function findPhoto(name, district) {
  const terms = [`${name} Nepal`, `${name} ${district} Nepal`];

  for (const term of terms) {
    const found = await commons({ action: "query", list: "search", srsearch: term, srnamespace: "6", srlimit: "10" });
    const titles = (found.query?.search ?? []).map((item) => item.title);
    if (titles.length === 0) continue;

    const details = await commons({
      action: "query",
      titles: titles.join("|"),
      prop: "imageinfo",
      iiprop: "extmetadata|url|size",
    });

    const pages = Object.values(details.query?.pages ?? {}).sort((a, b) => titles.indexOf(a.title) - titles.indexOf(b.title));
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info || !isPlausible(page.title, info.width, name)) continue;

      const licence = plain(info.extmetadata?.LicenseShortName?.value);
      if (!isFreeLicence(licence)) continue;

      const author = plain(info.extmetadata?.Artist?.value) || "Unknown author";
      const fileName = page.title.replace(/^File:/, "");
      return {
        url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName.replace(/ /g, "_"))}?width=1280`,
        alt: `${name}, Nepal`,
        credit: `${author}, ${licence}, via Wikimedia Commons`.slice(0, 200),
        sourceUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
        matched: fileName,
        approved: false,
      };
    }
  }
  return null;
}

const media = readMedia();
const added = new Set();
const report = [];
const note = (line) => {
  report.push(line);
  console.log(line);
};
const saveReport = () => fs.writeFileSync(new URL("photo-report.txt", DIR), `${report.join("\n")}\n`);
process.on("SIGINT", () => {
  saveReport();
  console.log("\nStopped. Progress is saved: run the same command again to continue.");
  process.exit(130);
});

console.log(`Looking for photos (at least ${MIN_WIDTH}px wide). Stop with Ctrl+C and run again to continue.`);

for (const fileName of provinceFiles()) {
  if (only && !fileName.startsWith(only)) continue;
  const file = readProvinceFile(fileName);

  const items = [
    ...file.destinations.map((item) => ({ item, key: destinationKey(item) })),
    ...(withAttractions ? file.attractions.map((item) => ({ item, key: attractionKey(item) })) : []),
  ];

  for (const { item, key } of items) {
    if (media[key]) continue; // already has a photo, approved or waiting for review

    try {
      const photo = await findPhoto(item.name, item.district ?? "");
      if (!photo) {
        note(`NO PHOTO    ${key}`);
        continue;
      }
      added.add(key);
      media[key] = photo;
      note(`CHECK THIS  ${key}  ->  ${photo.matched}  ${photo.sourceUrl}  (${photo.credit})`);

      // Save as we go, merged into the file as it is on disk right now.
      const latest = readMedia();
      added.forEach((name) => (latest[name] = media[name]));
      fs.writeFileSync(new URL("media.json", DIR), `${JSON.stringify(latest, null, 2)}\n`);
    } catch (error) {
      note(`ERROR       ${key}: ${error.message}`);
    }
  }
}

saveReport();
console.log(`\nSaved ${added.size} photo(s) for review in data/seed/national/media.json ("approved": false).`);
console.log("Open each link in the report. If the photo shows the place, set \"approved\": true. Then run: npm run seed:catalog -- --update");
