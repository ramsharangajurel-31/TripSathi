/**
 * Translation by English text. The English sentence IS the key:
 *   t("Log in")  ->  "लग इन" in Nepali, "Log in" in English.
 * Anything missing from the dictionary shows in English, so a gap never
 * breaks a screen. {name} placeholders are filled from `params`.
 * Pure (no browser needed), so it is tested offline.
 */
export function translate(dictionary, text, params) {
  const found = dictionary && Object.hasOwn(dictionary, text) ? dictionary[text] : text;
  if (!params) return found;
  return found.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(params, name) ? String(params[name]) : whole));
}
