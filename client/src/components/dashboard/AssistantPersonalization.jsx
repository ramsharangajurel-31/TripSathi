import { useId, useState } from "react";
import { toast } from "react-toastify";

import Card from "../ui/Card";
import useAuth from "../../hooks/useAuth";
import useT from "../../hooks/useT";

/**
 * One switch: may the travel assistant use the saved preferences to tailor its
 * answers? On by default. It never changes a cost or a date, only which places
 * and ideas the assistant puts first.
 */
export default function AssistantPersonalization() {
  const { t } = useT();
  const { user, saveAssistantSetting } = useAuth();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const enabled = user.aiPersonalization !== false;

  const change = async (event) => {
    setBusy(true);
    const result = await saveAssistantSetting(event.target.checked);
    setBusy(false);
    if (result.ok) toast.success(result.user.aiPersonalization === false ? t("The assistant will not use your preferences.") : t("The assistant will use your preferences."));
    else toast.error(result.error);
  };

  return (
    <Card title="Assistant" headingLevel="h2">
      <label htmlFor={id} className="prefs__option">
        <input id={id} type="checkbox" checked={enabled} onChange={change} disabled={busy} />
        <strong>{t("Tailor the assistant to my preferences")}</strong>
        <span>{t("The assistant is told your saved preferences, never your name, email or trips. It only changes which places and ideas it mentions first.")}</span>
      </label>
    </Card>
  );
}
