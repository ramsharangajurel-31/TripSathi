import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useMatch } from "react-router-dom";
import { FiMessageCircle, FiSend, FiX } from "react-icons/fi";

import useAiEnabled from "../../hooks/useAiEnabled";
import { chatRequest } from "../../services/aiApi";
import { toApiError } from "../../services/api";
import useT from "../../hooks/useT";

const STARTERS = ["Where should I go in October?", "Best places for a family with kids?", "What is a good budget for 5 days in Pokhara?"];
const GREETING = "Hi! I am the TripSathi assistant. Ask me about places, seasons, festivals or budgets in Nepal.";

// On a saved trip's page the assistant answers about THAT trip.
const TRIP_STARTERS = ["Is my budget realistic?", "What risks should I know about?", "Will the weather affect my plans?", "How could I save money on this trip?"];
const TRIP_GREETING = "Hi! Ask me about this trip: costs, risks, weather or ways to save. I can suggest changes, but I cannot change the trip myself.";
const TOOL_LABELS = {
  get_trip_summary: "your plan",
  get_costs: "costs",
  get_risks: "risks and permits",
  get_weather_plan: "the weather check",
  compare_options: "other ways to plan it",
  suggest_alternatives: "alternatives",
};

/**
 * Floating chat for travel questions, shown only when the server has an AI key.
 * The chat stays in this tab until it is closed for good (page reload clears it).
 * Replies are shown as plain text; places the assistant names become links.
 *
 * Props
 *  planPath   where "Plan this" goes: "/plan" or the dashboard's create-trip page
 */
export default function ChatAssistant({ planPath = "/plan" }) {
  const { t } = useT();
  const enabled = useAiEnabled();
  const tripId = useMatch("/dashboard/trips/:tripId")?.params.tripId;
  const [open, setOpen] = useState(false);
  // The conversation belongs to one page: a different saved trip starts a new one.
  const [chat, setChat] = useState({ key: "", list: [] }); // list items: { role, content, places?, toolsUsed? }
  const key = tripId ?? "";
  const messages = useMemo(() => (chat.key === key ? chat.list : []), [chat, key]);
  const setMessages = (list) => setChat({ key, list });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView?.({ block: "end" });
      inputRef.current?.focus();
    }
  }, [open, messages, busy]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!enabled) return null;

  const send = async (text) => {
    const content = text.trim();
    if (!content || busy) return;

    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      const answer = await chatRequest(next.map(({ role, content: body }) => ({ role, content: body })), tripId);
      setMessages([...next, { role: "assistant", content: answer.reply, places: answer.places, toolsUsed: answer.toolsUsed }]);
    } catch (failure) {
      setError(toApiError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat no-print">
      {open && (
        <section className="chat__panel" role="dialog" aria-label={t("Travel assistant")}>
          <header className="chat__header">
            <strong>{tripId ? "Ask about this trip" : "TripSathi assistant"}</strong>
            <button type="button" className="chat__close" onClick={() => setOpen(false)} aria-label={t("Close the assistant")}>
              <FiX aria-hidden="true" />
            </button>
          </header>

          <div className="chat__body" aria-live="polite">
            <p className="chat__bubble chat__bubble--bot">{tripId ? TRIP_GREETING : GREETING}</p>

            {messages.length === 0 && (
              <div className="chat__starters">
                {(tripId ? TRIP_STARTERS : STARTERS).map((line) => (
                  <button key={line} type="button" className="chat__chip" onClick={() => send(line)}>
                    {line}
                  </button>
                ))}
              </div>
            )}

            {messages.map((message, index) => (
              <div key={index} className={`chat__row chat__row--${message.role}`}>
                <p className={`chat__bubble chat__bubble--${message.role === "user" ? "me" : "bot"}`}>{message.content}</p>
                {message.toolsUsed?.length > 0 && (
                  <p className="chat__note">Checked: {[...new Set(message.toolsUsed.map((name) => TOOL_LABELS[name] || name))].join(", ")}</p>
                )}
                {message.places?.length > 0 && (
                  <div className="chat__places">
                    {message.places.map((place) => (
                      <span key={place.slug} className="chat__place">
                        <Link to={`/destinations/${place.slug}`} onClick={() => setOpen(false)}>
                          {place.name}
                        </Link>
                        <Link to={`${planPath}?destination=${place.slug}`} onClick={() => setOpen(false)}>{t("Plan this")}</Link>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {busy && <p className="chat__bubble chat__bubble--bot chat__typing">{t("Thinking...")}</p>}
            {error && (
              <p className="chat__error" role="alert">
                {error}
              </p>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="chat__form"
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
          >
            <input
              ref={inputRef}
              className="chat__input"
              value={draft}
              maxLength={1000}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t("Ask about Nepal...")}
              aria-label={t("Your question")}
            />
            <button type="submit" className="chat__send" disabled={busy || !draft.trim()} aria-label={t("Send")}>
              <FiSend aria-hidden="true" />
            </button>
          </form>
          <p className="chat__note">
            AI can make mistakes. Costs are estimates. Check details before you travel.
            {tripId && " This chat is not saved on the server and is cleared when you leave the page."}
            {messages.length > 0 && (
              <>
                {" "}
                <button type="button" className="chat__chip" onClick={() => setMessages([])}>{t("Clear conversation")}</button>
              </>
            )}
          </p>
        </section>
      )}

      {!open && (
        <button type="button" className="chat__launcher" onClick={() => setOpen(true)} aria-label={t("Ask the travel assistant")}>
          <FiMessageCircle aria-hidden="true" />
          <span>{t("Ask")}</span>
        </button>
      )}
    </div>
  );
}
