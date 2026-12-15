import { useId, useState } from "react";
import { FiCompass } from "react-icons/fi";
import { toast } from "react-toastify";

import Button from "../ui/Button";
import Card from "../ui/Card";
import { INTERESTS } from "../../data/destinations";
import useAuth from "../../hooks/useAuth";
import classNames from "../../utils/classNames";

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

/**
 * "What do you like?": interests, usual budget level and pace. Saved in the
 * profile and used to rank the places suggested on the dashboard.
 *
 * Props
 *  welcome    true on the dashboard for a new user: a friendlier title and a "Not now" button
 *  onDone     called after saving, or after "Not now"
 */
export default function TravelPreferences({ welcome = false, onDone }) {
  const { user, savePreferences } = useAuth();
  const saved = user.travelPreferences || {};
  const base = useId();

  const [interests, setInterests] = useState(saved.interests || []);
  const [level, setLevel] = useState(saved.budgetCategory || "standard");
  const [pace, setPace] = useState(saved.pace || "balanced");
  const [busy, setBusy] = useState(false);

  const toggle = (id) =>
    setInterests((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (interests.length === 0) {
      toast.error("Choose at least one thing you like.");
      return;
    }

    setBusy(true);
    const result = await savePreferences({ interests, budgetCategory: level, pace });
    setBusy(false);

    if (result.ok) {
      toast.success("Saved. Your suggestions are updated.");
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
            ? "Three quick answers, and your suggestions fit you from the start."
            : "Used to suggest places that suit you. Change them any time."}
        </p>

        <fieldset className="prefs__group">
          <legend>I enjoy</legend>
          <div className="prefs__chips">
            {INTERESTS.map((interest) => (
              <label key={interest.id} className={classNames("prefs__chip", interests.includes(interest.id) && "is-on")}>
                <input type="checkbox" checked={interests.includes(interest.id)} onChange={() => toggle(interest.id)} />
                {interest.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="prefs__group">
          <legend>I usually travel</legend>
          <div className="prefs__options">
            {LEVELS.map((item) => (
              <label key={item.value} className={classNames("prefs__option", level === item.value && "is-on")}>
                <input type="radio" name={`${base}-level`} value={item.value} checked={level === item.value} onChange={() => setLevel(item.value)} />
                <strong>{item.label}</strong>
                <span>{item.text}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="prefs__group">
          <legend>My pace</legend>
          <div className="prefs__chips">
            {PACES.map((item) => (
              <label key={item.value} className={classNames("prefs__chip", pace === item.value && "is-on")}>
                <input type="radio" name={`${base}-pace`} value={item.value} checked={pace === item.value} onChange={() => setPace(item.value)} />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="prefs__actions">
          <Button type="submit" loading={busy} leftIcon={<FiCompass />}>
            {welcome ? "Save and continue" : "Save preferences"}
          </Button>
          {welcome && (
            <Button variant="ghost" onClick={() => onDone?.()}>
              Not now
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
