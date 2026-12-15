// Helpers for the photo search (scripts/findPhotos.js). Plain text handling, so
// it can be tested without a network.

const FREE_LICENCE = /^(CC0|CC BY(?!-N)|CC BY-SA|Public domain|PD)/i;
const NOT_FREE = /\b(NC|ND)\b|-NC|-ND/i;

// Files that are rarely a good picture of a place.
const UNWANTED = /\b(map|flag|logo|emblem|coat of arms|seal|locator|location|diagram|chart|stamp|poster|screenshot|signature|plan of|panorama stitch)\b/i;

export const MIN_WIDTH = 1000;

export const isFreeLicence = (licence) => FREE_LICENCE.test(licence) && !NOT_FREE.test(licence);

/** Words of a place name that identify it ("Rani Mahal" -> ["rani", "mahal"]). */
export function nameWords(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !["the", "and", "national", "park", "temple"].includes(word));
}

/**
 * Is a Commons file plausible for this place? It must be a JPEG, wide enough,
 * not a map or logo, and its file name must contain a word of the place name.
 * The result is still saved for a person to confirm.
 */
export function isPlausible(fileTitle, width, name) {
  const title = String(fileTitle ?? "").replace(/^File:/i, "");
  if (!/\.jpe?g$/i.test(title)) return false;
  if (UNWANTED.test(title)) return false;
  if (!(width >= MIN_WIDTH)) return false;

  const words = nameWords(name);
  if (words.length === 0) return false;
  const lower = title.toLowerCase();
  return words.some((word) => lower.includes(word));
}
