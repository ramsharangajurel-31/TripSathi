/**
 * Light / dark theme. The choice is kept in localStorage ("light" or "dark").
 * With no saved choice the site follows the phone or computer setting.
 * The attribute on <html> is also set before React starts (see index.html),
 * so the page never flashes the wrong colours.
 */
const KEY = "tripsathi-theme";
const listeners = new Set();

const systemPrefersDark = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;

function readSaved() {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

/** The theme in use right now: "light" or "dark". */
export const getTheme = () => readSaved() ?? (systemPrefersDark() ? "dark" : "light");

function apply() {
  const theme = getTheme();
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0b141c" : "#0F766E");
  listeners.forEach((listener) => listener());
}

export function setTheme(theme) {
  try {
    window.localStorage.setItem(KEY, theme);
  } catch {
    // Private mode: the choice lasts until the page is closed only.
    document.documentElement.dataset.theme = theme;
  }
  apply();
}

export function subscribeTheme(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Follow the system setting live while the visitor has not chosen.
if (typeof window !== "undefined" && window.matchMedia) {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (readSaved() === null) apply();
  });
}
