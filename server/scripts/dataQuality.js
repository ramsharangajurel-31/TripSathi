// Prints how trustworthy the data is:  npm run data:quality
// The same numbers the admin "Data quality" page shows.

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { getDataQuality } from "../src/services/dataQuality.service.js";

const LABELS = {
  destinations: "Destinations",
  attractions: "Attractions",
  activities: "Activities",
  protectedAreas: "Park entry fees",
  routeLegs: "Route legs",
  riskProfiles: "Risk profiles",
};

try {
  await connectDatabase();
  const report = await getDataQuality();

  console.log("Data quality\n");
  console.log("Collection        total  verified  estimated  stale  verified %");
  for (const [key, row] of Object.entries(report.collections)) {
    console.log(
      `${LABELS[key].padEnd(17)} ${String(row.total).padStart(5)}  ${String(row.verified).padStart(8)}  ${String(row.estimated).padStart(9)}  ${String(row.stale).padStart(5)}  ${String(row.verifiedPercent).padStart(9)}%`
    );
  }

  const { gaps } = report;
  console.log("\nGaps");
  console.log(`  destinations without coordinates : ${gaps.destinationsWithoutCoordinates}`);
  console.log(`  attractions without coordinates  : ${gaps.attractionsWithoutCoordinates}`);
  console.log(`  destinations without a road leg  : ${gaps.destinationsWithoutRoadLeg}`);
  console.log(`  high destinations, no risk profile: ${gaps.highDestinationsWithoutRiskProfile}`);
  console.log(`  hidden destinations              : ${gaps.hiddenDestinations}`);
  console.log(`\nRoute legs by method: ${JSON.stringify(report.routeLegsByMethod)}`);
  console.log(`\n${report.note}`);
} catch (error) {
  console.error(`Failed: ${scrubMongoCredentials(error.message)}`);
  console.error(`Hint: ${explainConnectionError(error)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
