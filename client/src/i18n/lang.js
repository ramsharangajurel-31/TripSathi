import ne from "./ne";
import { translate } from "./translate";

/**
 * The language of the interface: "en" (default) or "ne". The choice is kept in
 * localStorage. Only the interface text changes; prices stay in NPR.
 */
const KEY = "tripsathi-lang";
const FONT_ID = "tripsathi-ne-font";
const FONT_URL = "https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap";
const listeners = new Set();

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ne", label: "नेपाली" },
];

export function getLang() {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "ne" ? "ne" : "en";
  } catch {
    return "en";
  }
}

/** Translate with the current language (for code outside React components). */
export const t = (text, params) => translate(getLang() === "ne" ? ne : null, text, params);

/** Sets <html lang> and loads the Devanagari font only when Nepali is used. */
export function applyLang() {
  const lang = getLang();
  document.documentElement.lang = lang;
  if (lang === "ne" && !document.getElementById(FONT_ID)) {
    const link = document.createElement("link");
    link.id = FONT_ID;
    link.rel = "stylesheet";
    link.href = FONT_URL;
    document.head.appendChild(link);
  }
  listeners.forEach((listener) => listener());
}

export function setLang(lang) {
  const next = lang === "ne" ? "ne" : "en";
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    // Private mode: the choice lasts until the page is closed only.
    document.documentElement.lang = next;
  }
  applyLang();
}

export function subscribeLang(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
