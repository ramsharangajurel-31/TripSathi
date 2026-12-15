// Search terms for the second lookup pass: the same place under other names.
// Pure text handling, so it can be tested without any network.

// Words that describe the kind of place. Wikidata often knows "Sarangkot" but not "Sarangkot Hill".
const KIND_WORDS =
  /\b(temple|mandir|mandira|gompa|gumba|monastery|national park|conservation area|hunting reserve|wildlife reserve|lake|tal|pass|base camp|valley|village|fort|durbar|cable car|suspension bridge|bridge|hill|viewing tower|view tower|viewpoint|waterfall|falls|botanical garden|ashram|bazaar)\b/gi;

const clean = (text) =>
  text
    .replace(/[(),]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Common alternative spellings of Nepali place names.
const SPELLINGS = [
  [/\bgaun\b/i, "gaon"],
  [/\bgaon\b/i, "gaun"],
  [/\bpokhari\b/i, "pokhara"],
  [/\bchhetra\b/i, "kshetra"],
  [/\bkshetra\b/i, "chhetra"],
  [/\bchowk\b/i, "chok"],
  [/ph/i, "f"],
  [/\bsh/i, "s"],
  [/chh/i, "ch"],
  [/bh/i, "b"],
  [/dh/i, "d"],
  [/kh/i, "k"],
  [/\bgadhi\b/i, "garhi"],
];

/**
 * Other search terms for one place, best first, never repeating the original.
 * `lookup` is the term already tried; `name` is the place's own name.
 */
export function alternativeTerms(lookup, name = "") {
  const original = clean(lookup ?? "");
  const seen = new Set([original.toLowerCase()]);
  const terms = [];

  const add = (term) => {
    const value = clean(term);
    if (value.length < 3 || seen.has(value.toLowerCase())) return;
    seen.add(value.toLowerCase());
    terms.push(value);
  };

  add(name);
  add(original.replace(KIND_WORDS, " "));
  add(name.replace(KIND_WORDS, " "));
  [original, name].forEach((base) => {
    SPELLINGS.forEach(([pattern, replacement]) => {
      if (pattern.test(base)) add(base.replace(pattern, replacement));
    });
  });

  return terms.slice(0, 6);
}

/** The question put to OpenStreetMap's search: the place, its district and the country. */
export function nominatimQuery(name, district = "") {
  return clean([name, district, "Nepal"].filter(Boolean).join(", "));
}
