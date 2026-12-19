import { FiMoon, FiSun } from "react-icons/fi";

import useT from "../../hooks/useT";
import useTheme from "../../hooks/useTheme";

/** Round button that switches between the light and dark look. */
export default function ThemeToggle({ className = "" }) {
  const { theme, toggle } = useTheme();
  const { t } = useT();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      onClick={toggle}
      aria-label={dark ? t("Switch to light mode") : t("Switch to dark mode")}
      title={dark ? t("Light mode") : t("Dark mode")}
    >
      {dark ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
    </button>
  );
}
