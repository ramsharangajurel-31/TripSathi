import useT from "../../hooks/useT";

/** Small button that switches the interface between English and Nepali. */
export default function LanguageSwitch({ className = "" }) {
  const { lang, setLang, t } = useT();
  const next = lang === "ne" ? "en" : "ne";

  return (
    <button
      type="button"
      className={`lang-switch ${className}`.trim()}
      onClick={() => setLang(next)}
      aria-label={t("Change language")}
      lang={next}
    >
      {next === "ne" ? "नेपाली" : "English"}
    </button>
  );
}
