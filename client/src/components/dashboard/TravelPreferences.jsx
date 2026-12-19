import { useId, useState } from "react";
import { FiCompass } from "react-icons/fi";
import { toast } from "react-toastify";

import Button from "../ui/Button";
import Card from "../ui/Card";
import { INTERESTS } from "../../data/destinations";
import useAuth from "../../hooks/useAuth";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

const LEVELS = [
  { value: "budget", label: "Budget", text: "Simple stays, local food" },
  { value: "standard", label: "Standard", text: "Comfortable and balanced" },
  { value: "premium", label: "Premium", text: "Better hotels and transport" },
];

const PACES = [
  { value: "relaxed", label: "Relaxed" },
  { value: "balanced", label: "Balanced" },
  { value: "packed", label: "Packed" },
];

const STAYS = [
  { value: "homestay", label: "Homestay" },
  { value: "guesthouse", label: "Guesthouse" },
  { value: "hotel", label: "Hotel" },
  { value: "resort", label: "Resort" },
];

const MOVES = [
  { value: "tourist-bus", label: "Tourist bus" },
  { value: "private-car", label: "Private car or jeep" },
  { value: "flight", label: "Domestic flight where available" },
];

const EFFORTS = [
  { value: "easy", label: "Easy" },
  { value: "moderate", label: "Moderate" },
  { value: "challenging", label: "Challenging" },
];

// A group of "no preference" or one choice, shown as chips.
function ChoiceGroup({ legend, name, options, value, onChange }) {
  const { t } = useT();
  const all = [{ value: "", label: "No preference" }, ...options];
  return (
    <fieldset className="prefs__group">
      <legend>{t(legend)}</legend>
      <div className="prefs__chips">
        {all.map((item) => (
          <label key={item.value || "none"} className={classNames("prefs__chip", value === item.value && "is-on")}>
            <input type="radio" name={name} value={item.value} checked={value === item.value} onChange={() => onChange(item.value)} />
            {t(item.label)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * "What do you like?": interests, usual budget level and pace. Saved in the
 * profile and used to rank the places suggested on the dashboard.
 *
 * Props
 *  welcome    true on the dashboard for a new user: a friendlier title and a "Not now" button
 *  onDone     called after saving, or after "Not now"
 */
export default function TravelPreferences({ welcome = false, onDone }) {
  const { t } = useT();
  const { user, savePreferences } = useAuth();
  const saved = user.travelPreferences || {};
  const base = useId();

  const [interests, setInterests] = useState(saved.interests || []);
  const [level, setLevel] = useState(saved.budgetCategory || "standard");
  const [pace, setPace] = useState(saved.pace || "balanced");
  const [stay, setStay] = useState(saved.accommodation || "");
  const [move, setMove] = useState(saved.transport || "");
  const [effort, setEffort] = useState(saved.intensity || "");
  const [busy, setBusy] = useState(false);

  const toggle = (id) =>
    setInterests((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (interests.length === 0) {
      toast.error(t("Choose at least one thing you like."));
      return;
    }

    setBusy(true);
    const result = await savePreferences({
      interests,
      budgetCategory: level,
      pace,
      ...(stay && { accommodation: stay }),
      ...(move && { transport: move }),
      ...(effort && { intensity: effort }),
    });
    setBusy(false);

    if (result.ok) {
      toast.success(t("Saved. Your suggestions are updated."));
      onDone?.();
    } else {
      toast.error(result.error);
    }
  };

  return (
    <Card
      title={welcome ? "Welcome! Tell us what you like" : "Travel preferences"}
      headingLevel="h2"
      className="prefs"
    >
      <form onSubmit={handleSubmit} noValidate>
        <p className="prefs__intro">
          {welcome
            ? t("Three quick answers, and your suggestions fit you from the start.")
            : t("Used to suggest places that suit you and to start new trips with your usual choices. Change them any time.")}
        </p>

        <fieldset className="prefs__group">
          <legend>{t("I enjoy")}</legend>
          <div className="prefs__chips">
            {INTERESTS.map((interest) => (
              <label key={interest.id} className={classNames("prefs__chip", interests.includes(interest.id) && "is-on")}>
                <input type="checkbox" checked={interests.includes(interest.id)} onChange={() => toggle(interest.id)} />
                {t(interest.label)}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="prefs__group">
          <legend>{t("I usually travel")}</legend>
          <div className="prefs__options">
            {LEVELS.map((item) => (
              <label key={item.value} className={classNames("prefs__option", level === item.value && "is-on")}>
                <input type="radio" name={`${base}-level`} value={item.value} checked={level === item.value} onChange={() => setLevel(item.value)} />
                <strong>{t(item.label)}</strong>
                <span>{t(item.text)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="prefs__group">
          <legend>{t("My pace")}</legend>
          <div className="prefs__chips">
            {PACES.map((item) => (
              <label key={item.value} className={classNames("prefs__chip", pace === item.value && "is-on")}>
                <input type="radio" name={`${base}-pace`} value={item.value} checked={pace === item.value} onChange={() => setPace(item.value)} />
                {t(item.label)}
              </label>
            ))}
          </div>
        </fieldset>

        <ChoiceGroup legend="Where I like to stay" name={`${base}-stay`} options={STAYS} value={stay} onChange={setStay} />
        <ChoiceGroup legend="How I like to get around" name={`${base}-move`} options={MOVES} value={move} onChange={setMove} />
        <ChoiceGroup legend="How active I like to be" name={`${base}-effort`} options={EFFORTS} value={effort} onChange={setEffort} />

        <div className="prefs__actions">
          <Button type="submit" loading={busy} leftIcon={<FiCompass />}>
            {welcome ? t("Save and continue") : t("Save preferences")}
          </Button>
          {welcome && (
            <Button variant="ghost" onClick={() => onDone?.()}>{t("Not now")}</Button>
          )}
        </div>
      </form>
    </Card>
  );
}
