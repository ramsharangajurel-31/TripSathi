// Turns the protected-area fee CSV and the area-to-destination links into
// database records. No database access here, so it can be tested offline.

import { slugify } from "../../src/utils/slug.js";

const COLUMNS = [
  "protected_area",
  "category",
  "nepali_fee_npr_per_person_per_entry",
  "saarc_fee_npr_per_person_per_entry",
  "foreigner_fee_npr_per_person_per_entry",
  "child_discount",
  "source_name",
  "source_url",
  "source_note",
  "checked_on",
];

/** Reads CSV text (quotes and a leading byte-order mark allowed) into rows of text. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];

    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);

  return rows;
}

const wholeRupees = (text) => (/^\d{1,6}$/.test(String(text).trim()) ? Number(text) : null);

/** "Below 10 years free" gives 10. Anything else gives null. */
export function childFreeAge(text) {
  const match = /below\s+(\d{1,2})\s+year/i.exec(String(text));
  return match ? Number(match[1]) : null;
}

/**
 * Returns { records, errors }. A row with a problem is reported and left out,
 * never guessed. `links` is the "links" object of protected-area-links.json.
 */
export function buildProtectedAreas(csvText, links = {}, { knownDestinations = null } = {}) {
  const errors = [];
  const rows = parseCsv(csvText);
  const header = (rows.shift() ?? []).map((value) => value.trim());

  const missing = COLUMNS.filter((name) => !header.includes(name));
  if (missing.length > 0) return { records: [], errors: [`The CSV is missing the columns: ${missing.join(", ")}.`] };

  const at = (row, name) => (row[header.indexOf(name)] ?? "").trim();
  const records = [];
  const seen = new Set();

  rows.forEach((row, index) => {
    const line = index + 2;
    const name = at(row, "protected_area");
    const problems = [];

    const fees = {
      nepali: wholeRupees(at(row, "nepali_fee_npr_per_person_per_entry")),
      saarc: wholeRupees(at(row, "saarc_fee_npr_per_person_per_entry")),
      foreigner: wholeRupees(at(row, "foreigner_fee_npr_per_person_per_entry")),
    };
    for (const [who, value] of Object.entries(fees)) {
      if (value === null) problems.push(`the ${who} fee is not a whole number`);
    }

    const age = childFreeAge(at(row, "child_discount"));
    if (age === null) problems.push(`the child rule "${at(row, "child_discount")}" is not understood`);

    const checkedOn = at(row, "checked_on");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkedOn)) problems.push("checked_on must be YYYY-MM-DD");

    const sourceUrl = at(row, "source_url");
    if (!/^https?:\/\/\S+$/i.test(sourceUrl)) problems.push("source_url must be a web address");
    if (!at(row, "source_name")) problems.push("source_name is empty");
    if (name.length < 2) problems.push("the name is empty");

    const slug = slugify(name);
    if (seen.has(slug)) problems.push("the same area appears twice");
    seen.add(slug);

    const destinations = links[name] ?? [];
    if (!(name in links)) problems.push("it has no entry in protected-area-links.json (use [] for none)");
    if (knownDestinations) {
      const unknown = destinations.filter((item) => !knownDestinations.has(item));
      if (unknown.length > 0) problems.push(`unknown destinations: ${unknown.join(", ")}`);
    }

    if (problems.length > 0) {
      errors.push(`Line ${line} (${name || "no name"}): ${problems.join("; ")}.`);
      return;
    }

    records.push({
      name,
      slug,
      category: at(row, "category"),
      fees,
      childFreeBelowAge: age,
      sourceNote: at(row, "source_note"),
      checkedOn,
      destinations,
      dataSource: { name: at(row, "source_name"), url: sourceUrl },
      // Stays "estimated" (awaiting verification) until a person checks it.
      verificationStatus: "estimated",
    });
  });

  return { records, errors };
}
