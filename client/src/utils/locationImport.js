import { parseCsv } from "./csv";

// Works out what a CSV of coordinates would change. Pure: it touches nothing.
// The file is the one the admin tables export (Name, Destination, Latitude,
// Longitude ...), filled in; extra columns are ignored.

const LAT = [26, 31];
const LNG = [80, 89];

const norm = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const find = (headers, names) => headers.findIndex((header) => names.includes(header));

/**
 * kind: "destinations" | "attractions"
 * rows: the records now in the table ({ id, name, destinationName?, location })
 * Returns { updates: [{ row, location }], skipped: [{ line, text, reason }], blank, error }
 */
export function planLocationImport(csvText, rows, { kind, onlyMissing = true } = {}) {
  const cells = parseCsv(csvText);
  const result = { updates: [], skipped: [], blank: 0, error: "" };
  if (cells.length < 2) return { ...result, error: "The file has no rows." };

  const headers = cells[0].map(norm);
  const slugAt = find(headers, ["slug"]);
  const nameAt = find(headers, ["name"]);
  const destAt = find(headers, ["destination"]);
  const latAt = find(headers, ["latitude", "lat"]);
  const lngAt = find(headers, ["longitude", "lng", "lon", "long"]);

  if (latAt < 0 || lngAt < 0) return { ...result, error: "The file needs Latitude and Longitude columns." };
  if (nameAt < 0 && slugAt < 0) return { ...result, error: "The file needs a Name column (or Slug for destinations)." };
  if (kind === "attractions" && nameAt < 0) return { ...result, error: "The file needs a Name column." };

  const byId = new Map(rows.map((row) => [norm(row.id), row]));
  const byKey = new Map();
  const byName = new Map();
  for (const row of rows) {
    byKey.set(`${norm(row.name)}|${norm(row.destinationName)}`, row);
    byName.set(norm(row.name), byName.has(norm(row.name)) ? null : row); // null: the name is not unique
  }

  const used = new Set();

  cells.slice(1).forEach((line, index) => {
    const number = index + 2;
    const text = norm(line[nameAt] ?? line[slugAt]);
    const skip = (reason) => result.skipped.push({ line: number, text: line[nameAt] || line[slugAt] || "", reason });

    const latText = String(line[latAt] ?? "").trim();
    const lngText = String(line[lngAt] ?? "").trim();
    if (!latText && !lngText) {
      result.blank += 1;
      return;
    }

    let row;
    if (kind === "destinations") {
      row = (slugAt >= 0 && byId.get(norm(line[slugAt]))) || byName.get(text) || null;
    } else if (destAt >= 0) {
      row = byKey.get(`${text}|${norm(line[destAt])}`) || null;
    } else {
      row = byName.get(text) || null;
      if (row === null && byName.has(text)) return skip("The name is not unique: add a Destination column.");
    }
    if (!row) return skip("No record with this name.");
    if (used.has(row.id)) return skip("Listed more than once.");

    const latitude = Number(latText);
    const longitude = Number(lngText);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return skip("Latitude and longitude must be numbers.");
    if (latitude >= LNG[0] && latitude <= LNG[1] && longitude >= LAT[0] && longitude <= LAT[1]) {
      return skip("Latitude and longitude look swapped.");
    }
    if (latitude < LAT[0] || latitude > LAT[1] || longitude < LNG[0] || longitude > LNG[1]) {
      return skip("These coordinates are outside Nepal.");
    }
    if (onlyMissing && row.location) return skip("Already has a location (kept).");

    used.add(row.id);
    result.updates.push({ row, location: { type: "Point", coordinates: [longitude, latitude] } });
  });

  return result;
}
