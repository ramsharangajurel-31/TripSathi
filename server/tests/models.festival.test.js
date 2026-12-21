import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

import { Festival } from "../src/models/index.js";
import { errorPaths } from "./fixtures.js";

const occurrence = (changes = {}) => ({
  year: 2026,
  label: "Public holidays",
  status: "official",
  startDate: "2026-10-17",
  endDate: "2026-10-23",
  sourceName: "Ministry of Home Affairs, List of Public Holidays 2083 BS",
  checkedOn: "2026-12-19",
  ...changes,
});
const valid = () => ({
  name: "Dashain",
  slug: "dashain",
  usualTiming: "September or October (about 15 days)",
  months: [9, 10],
  blurb: "The biggest festival of the year, with family gatherings across the country.",
  places: ["gorkha"],
  occurrences: [occurrence()],
});
const make = (changes = {}) => new Festival({ ...valid(), ...changes });

describe("Festival model", () => {
  it("accepts a valid festival and applies defaults", async () => {
    const festival = make();
    assert.deepEqual(await errorPaths(festival), []);
    assert.equal(festival.status, "active");
    assert.equal(festival.occurrences[0].reviewState, "pending");
  });

  it("accepts a festival with no dated occurrence (usual months only)", async () => {
    assert.deepEqual(await errorPaths(make({ occurrences: [] })), []);
  });

  it("needs months from 1 to 12 without repeats", async () => {
    for (const months of [[], [0], [13], [1, 1], [1.5]]) {
      assert.ok((await errorPaths(make({ months }))).includes("months"), JSON.stringify(months));
    }
  });

  it("needs a clean slug", async () => {
    assert.ok((await errorPaths(make({ slug: "Bad Slug" }))).includes("slug"));
  });

  it("reports which occurrence is wrong", async () => {
    const paths = await errorPaths(make({ occurrences: [occurrence(), occurrence({ label: "Other", sourceName: "" })] }));
    assert.ok(paths.includes("occurrences.1.sourceName"), paths.join(", "));
    assert.ok(!paths.some((path) => path.startsWith("occurrences.0")));
  });

  it("rejects the same dated occurrence twice", async () => {
    const paths = await errorPaths(make({ occurrences: [occurrence(), occurrence()] }));
    assert.ok(paths.includes("occurrences.1.label"));
  });

  it("rejects a date in the wrong format", async () => {
    assert.ok((await errorPaths(make({ occurrences: [occurrence({ startDate: "17/10/2026" })] }))).length > 0);
  });
});

describe("festivals seed file", () => {
  const { festivals } = JSON.parse(fs.readFileSync(new URL("../data/seed/festivals.json", import.meta.url), "utf8"));

  it("has valid festivals with unique slugs", async () => {
    assert.ok(festivals.length > 0);
    assert.equal(new Set(festivals.map((item) => item.slug)).size, festivals.length);
    for (const data of festivals) {
      assert.deepEqual(await errorPaths(new Festival(data)), [], data.slug);
    }
  });

  it("only carries dated occurrences that name a source and are still pending review", () => {
    for (const data of festivals) {
      for (const item of data.occurrences) {
        assert.equal(item.status, "official", data.slug);
        assert.ok(item.sourceName && item.checkedOn, data.slug);
        assert.equal(item.reviewState, "pending", data.slug);
      }
    }
  });

  it("gives no dates to festivals that are not in the holiday list", () => {
    const undated = ["janai-purnima", "tiji", "mani-rimdu", "vivah-panchami", "maghe-sankranti"];
    for (const slug of undated) {
      assert.deepEqual(festivals.find((item) => item.slug === slug)?.occurrences, [], slug);
    }
  });
});
