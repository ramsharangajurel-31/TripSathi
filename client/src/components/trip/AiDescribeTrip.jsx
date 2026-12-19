import { useState } from "react";
import { FiInfo, FiZap } from "react-icons/fi";

import Button from "../ui/Button";
import Input from "../ui/Input";
import { extractTripRequest } from "../../services/aiApi";
import { toApiError } from "../../services/api";
import useT from "../../hooks/useT";

const EXAMPLE = "e.g. A relaxed 5-day trip to Pokhara for 2 adults and a child in October, budget around Rs 80,000, we love lakes and good food.";

/**
 * "Describe your trip": the traveler writes a few sentences, the assistant fills
 * the form, and the traveler reviews and changes it. Nothing is saved from here.
 * It shows how the request was understood and what is still missing.
 *
 * Props
 *  onApply(form)   puts the understood answers into the wizard
 */
export default function AiDescribeTrip({ onApply }) {
  const { t } = useT();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const run = async (event) => {
    event.preventDefault();
    if (text.trim().length < 5 || busy) return;
    setBusy(true);
    setError("");
    try {
      const answer = await extractTripRequest(text.trim());
      setResult(answer);
      if (Object.keys(answer.form).length > 0) onApply(answer.form);
    } catch (failure) {
      setError(toApiError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ai-describe" onSubmit={run}>
      <div className="ai-describe__head">
        <FiZap aria-hidden="true" />
        <strong>{t("Describe your trip, we fill the form")}</strong>
      </div>
      <Input
        as="textarea"
        rows={3}
        name="aiDescribe"
        label={t("Your trip in your own words")}
        placeholder={EXAMPLE}
        maxLength={1500}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="ai-describe__actions">
        <Button type="submit" size="sm" loading={busy} disabled={text.trim().length < 5} leftIcon={<FiZap />}>{t("Fill the form for me")}</Button>
        <span className="ai-describe__note">{t("You can check and change every answer before anything is planned.")}</span>
      </div>

      {error && (
        <div className="alert alert--danger" role="alert">
          {error}
        </div>
      )}

      {result && (
        <div className="ai-describe__result" role="status">
          {Object.keys(result.form).length === 0 && <p>{t("I could not find trip details in that. Try adding a place, days, group size or budget.")}</p>}
          {result.understood.length > 0 && (
            <ul>
              {result.understood.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          {result.questions.length > 0 && (
            <div className="ai-describe__questions">
              <p>
                <FiInfo aria-hidden="true" />{t("Still missing:")}</p>
              <ul>
                {result.questions.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
