// Gives destinations that have attractions but NO activities a few simple
// "Visit ..." activities, so the planner can fill their days:
//
//   npm run seed:activities -- --dry-run    show what would be added, write nothing
//   npm run seed:activities                 add them
//
// Safe to repeat: a destination that already has any activity is left alone,
// and an activity is never added twice. The new activities are marked
// "estimated"; an administrator can edit or hide them in the admin pages.

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { Activity, Attraction, Destination } from "../src/models/index.js";
import { pickActivities } from "./lib/derivedActivities.js";

const dryRun = process.argv.includes("--dry-run");

try {
  await connectDatabase();

  const destinations = await Destination.find({ status: "active" }, { slug: 1, name: 1 }).sort({ slug: 1 }).lean();
  const withActivities = new Set((await Activity.distinct("destination")).map(String));

  let destinationCount = 0;
  let created = 0;
  let skipped = 0;
  const withoutAttractions = [];

  for (const destination of destinations) {
    if (withActivities.has(String(destination._id))) continue;

    const attractions = await Attraction.find({ destination: destination._id, status: "active" }).lean();
    const picked = pickActivities(attractions);
    if (picked.length === 0) {
      withoutAttractions.push(destination.slug);
      continue;
    }

    destinationCount += 1;
    console.log(`${destination.slug}: ${picked.map((item) => item.name).join("; ")}`);

    for (const data of picked) {
      if (dryRun) {
        created += 1;
        continue;
      }
      try {
        await Activity.create({ ...data, destination: destination._id });
        created += 1;
      } catch (error) {
        skipped += 1;
        console.warn(`  skipped "${data.name}": ${error.message}`);
      }
    }
  }

  console.log(
    `${dryRun ? "Would add" : "Added"} ${created} activities to ${destinationCount} destinations` +
      `${skipped ? `, ${skipped} skipped` : ""}.`
  );
  if (withoutAttractions.length > 0) {
    console.log(`No attractions to build from (${withoutAttractions.length}): ${withoutAttractions.join(", ")}`);
  }
} catch (error) {
  console.error(`Seeding activities FAILED: ${scrubMongoCredentials(error.message)}`);
  console.error(`Hint: ${explainConnectionError(error)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
