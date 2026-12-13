import assert from "node:assert/strict";
import { describe, it } from "node:test";

import mongoose from "mongoose";

import { ATTRACTION_TYPES, DESTINATION_CATEGORIES, INTERESTS, PROVINCES } from "../src/constants.js";
import { Attraction, Destination } from "../src/models/index.js";
import {
  attractionKey,
  insideProvince,
  loadNationalCatalog,
  provinceFiles,
  readLocations,
  readProvinceFile,
} from "../scripts/lib/nationalSeed.js";

const files = provinceFiles().map((name) => ({ name, ...readProvinceFile(name) }));
const catalog = loadNationalCatalog();

describe("the nationwide catalog files", () => {
  it("each file names a real province, and the records belong to it", () => {
    assert.ok(files.length >= 1);
    files.forEach((file) => assert.ok(PROVINCES.includes(file.province), `${file.name}: unknown province`));
    catalog.destinations.forEach((item) => assert.ok(PROVINCES.includes(item.province)));
  });

  it("every destination passes the same checks as the database", async () => {
    for (const record of catalog.destinations) {
      await assert.doesNotReject(() => new Destination(record).validate(), `${record.slug}`);
      assert.ok(DESTINATION_CATEGORIES.includes(record.category), `${record.slug}: category`);
      assert.ok(record.interests.every((id) => INTERESTS.includes(id)), `${record.slug}: interests`);
    }
  });

  it("every attraction passes the database checks and belongs to a destination in the files", async () => {
    const slugs = new Set(catalog.destinations.map((item) => item.slug));

    for (const record of catalog.attractions) {
      assert.ok(slugs.has(record.destination), `${record.name}: unknown destination "${record.destination}"`);
      assert.ok(ATTRACTION_TYPES.includes(record.type), `${record.name}: type`);
      assert.equal(record.entryFee, null, `${record.name}: entry fees must stay unknown until checked`);

      const attraction = new Attraction({ ...record, destination: new mongoose.Types.ObjectId() });
      await assert.doesNotReject(() => attraction.validate(), `${record.name}`);
    }
  });

  it("slugs are unique, and so is each attraction name within its destination", () => {
    const slugs = catalog.destinations.map((item) => item.slug);
    assert.equal(new Set(slugs).size, slugs.length);

    const keys = catalog.attractions.map(attractionKey);
    assert.equal(new Set(keys).size, keys.length);
  });

  it("every record is marked as an estimate", () => {
    [...catalog.destinations, ...catalog.attractions].forEach((record) =>
      assert.equal(record.verificationStatus, "estimated")
    );
  });

  it("any saved coordinates are plausible for the province of their place", () => {
    const locations = readLocations();
    const provinceOf = new Map(files.flatMap((file) => file.destinations.map((item) => [item.slug, file.province])));

    for (const [key, point] of Object.entries(locations)) {
      const province = provinceOf.get(key.split("/")[0]);
      assert.ok(province, `${key}: not in any file`);
      assert.ok(insideProvince(province, point.latitude, point.longitude), `${key}: outside ${province}`);
    }
  });
});
