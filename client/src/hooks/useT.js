import { useCallback, useSyncExternalStore } from "react";

import ne from "../i18n/ne";
import { getLang, setLang, subscribeLang } from "../i18n/lang";
import { translate } from "../i18n/translate";

/** { t, lang, setLang }: t("English text", { name }) in the chosen language. */
export default function useT() {
  const lang = useSyncExternalStore(subscribeLang, getLang, () => "en");
  const t = useCallback((text, params) => translate(lang === "ne" ? ne : null, text, params), [lang]);
  return { t, lang, setLang };
}
