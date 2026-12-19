// Finds names that are probably the same place or activity written twice.
// Pure: no database. It only REPORTS pairs; nothing is merged, hidden or deleted.
//
// The database already refuses two names that are identical after lower-casing
// and trimming. This finds the ones that slip past that:
//   "same"      identical once spacing, punctuation and accents are ignored
//               ("Phewa Lake" and "Phewa-Lake", "Café" and "Cafe")
//   "one-letter" one letter added, removed or changed ("Pashupatinath" and
//               "Pashupatinaht"); only for names of at least MIN_LENGTH letters,
//               so short names such as "Bhaktapur" vs "Bhaktapor" do not flood the list

export const MIN_LENGTH = 8;
export const MAX_PAIRS = 100;

export const normalizeName = (name) =>
  String(name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

/** True when `a` and `b` differ by exactly one inserted, removed or changed character. */
export function oneEditApart(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;

  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;

  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1); // one change
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.slice(i) === long.slice(i + 1); // one insertion
}

/**
 * items: [{ id, name, scope }]  (only names in the same scope are compared;
 * scope is the destination for attractions and activities)
 * Returns up to MAX_PAIRS of [{ scope, a: {id,name}, b: {id,name}, reason }].
 */
export function findNearDuplicates(items) {
  const byScope = new Map();
  for (const item of items) {
    const key = normalizeName(item.name);
    if (!key) continue;
    const list = byScope.get(item.scope) ?? [];
    list.push({ ...item, key });
    byScope.set(item.scope, list);
  }

  const pairs = [];
  for (const [scope, list] of byScope) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        let reason = null;
        if (a.key === b.key) reason = "same";
        else if (Math.min(a.key.length, b.key.length) >= MIN_LENGTH && oneEditApart(a.key, b.key)) reason = "one-letter";
        if (reason) pairs.push({ scope, a: { id: a.id, name: a.name }, b: { id: b.id, name: b.name }, reason });
        if (pairs.length >= MAX_PAIRS) return pairs;
      }
    }
  }
  return pairs;
}
