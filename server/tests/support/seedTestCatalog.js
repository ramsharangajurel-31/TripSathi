import fs from "node:fs";

import { clearCollections } from "./testDb.js";

/**
 * Loads the seeded catalog (data/seed/*.json) into the TEST database, so the
 * planner has something to plan with. Replaces whatever the test database held.
 */
export async function seedTestCatalog() {
  const { Activity, Attraction, Destination } = await import("../../src/models/index.js");
  const read = (name) =>
    JSON.parse(fs.readFileSync(new URL(`../../data/seed/${name}`, import.meta.url), "utf8"));

  await clearCollections(Activity, Attraction, Destination);

  const destinations = await Destination.create(read("destinations.json"));
  const idBySlug = new Map(destinations.map((item) => [item.slug, item._id]));
  const withDestination = (item) => ({ ...item, destination: idBySlug.get(item.destination) });

  await Activity.create(read("activities.json").map(withDestination));
  await Attraction.create(read("attractions.json").map(withDestination));
}