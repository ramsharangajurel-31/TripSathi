import { useSyncExternalStore } from "react";

import { getTheme, setTheme, subscribeTheme } from "../utils/theme";

/** { theme: "light" | "dark", toggle } */
export default function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => "light");
  return { theme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") };
}
