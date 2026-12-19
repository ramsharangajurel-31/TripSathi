// ==========================================================================
// Protected-area entry fees
//
// A trip carries a SNAPSHOT of the fees for the protected areas it visits
// (trip.parkFees), taken when the plan was made. The cost is then worked out
// from the snapshot and the trip's travellers, so it stays correct when the
// number of travellers changes (what-if) and never needs the database.
//
// Rules:
//  - Charged once per area per trip (the fee is "per person per entry").
//  - The traveller's nationality picks the fee: nepali, saarc or foreigner.
//  - Children are counted as under 10 and free (the app does not ask their
//    ages). Say so wherever the fee is shown.
//  - VAT is not included.
//  - Fees are awaiting verification until a person verifies them.
// ==========================================================================

export const NATIONALITIES = Object.freeze(["nepali", "saarc", "foreigner"]);
export const DEFAULT_NATIONALITY = "nepali";

export const PARK_FEE_NOTE =
  "Entry fees are per person, charged once per area. VAT is not included (some sources add 13% for foreign visitors). Children are counted as under 10 and free. Fees are awaiting verification.";

/**
 * The areas a trip passes through, as a plain list stored on the trip.
 * `catalog.protectedAreas` may be missing (older tests, no data): then no fees.
 */
export function snapshotParkFees(catalog, destinationIds = []) {
  const areas = catalog.protectedAreas ?? [];
  const visited = new Set(destinationIds);
  const snapshot = [];

  for (const area of areas) {
    const triggers = area.destinations.filter((slug) => visited.has(slug));
    if (triggers.length === 0) continue;

    snapshot.push({
      slug: area.slug,
      name: area.name,
      category: area.category,
      fees: { nepali: area.fees.nepali, saarc: area.fees.saarc, foreigner: area.fees.foreigner },
      childFreeBelowAge: area.childFreeBelowAge,
      destinations: triggers,
      verificationStatus: area.verificationStatus ?? "estimated",
      checkedOn: area.checkedOn ?? null,
      sourceName: area.sourceName ?? null,
    });
  }

  return snapshot.sort((a, b) => a.name.localeCompare(b.name));
}

const nationalityOf = (trip) => {
  const chosen = trip?.preferences?.nationality;
  return NATIONALITIES.includes(chosen) ? chosen : DEFAULT_NATIONALITY;
};

/** One line per area: { slug, name, perPerson, payers, total, verificationStatus, ... } */
export function getParkFeeLines(trip) {
  const items = Array.isArray(trip?.parkFees) ? trip.parkFees : [];
  const nationality = nationalityOf(trip);
  const adults = trip?.travelers?.adults || 0;
  const children = trip?.travelers?.children || 0;

  return items.map((item) => {
    const perPerson = item.fees?.[nationality] ?? 0;
    const childrenPay = (item.childFreeBelowAge ?? 0) <= 0;
    const payers = adults + (childrenPay ? children : 0);

    return {
      slug: item.slug,
      name: item.name,
      nationality,
      perPerson,
      payers,
      total: Math.round(perPerson * payers),
      verificationStatus: item.verificationStatus ?? "estimated",
      checkedOn: item.checkedOn ?? null,
      sourceName: item.sourceName ?? null,
    };
  });
}

export const getParkFeesTotal = (trip) => getParkFeeLines(trip).reduce((sum, line) => sum + line.total, 0);
