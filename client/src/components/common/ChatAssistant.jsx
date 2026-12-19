import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FiMessageCircle, FiSend, FiX } from "react-icons/fi";

import useAiEnabled from "../../hooks/useAiEnabled";
import { chatRequest } from "../../services/aiApi";
import { toApiError } from "../../services/api";

const STARTERS = ["Where should I go in October?", "Best places for a family with kids?", "What is a good budget for 5 days in Pokhara?"];
const GREETING = "Hi! I am the TripSathi assistant. Ask me about places, seasons, festivals or budgets in Nepal.";

/**
 * Floating chat for travel questions, shown only when the server has an AI key.
 * The chat stays in this tab until it is closed for good (page reload clears it).
 * Replies are shown as plain text; places the assistant names become links.
 *
 * Props
 *  planPath   where "Plan this" goes: "/plan" or the dashboard's create-trip page
 */
export default function ChatAssistant({ planPath = "/plan" }) {
  const enabled = useAiEnabled();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]); // { role, content, places? }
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
      const answer = await chatRequest(next.map(({ role, content: body }) => ({ role, content: body })));
      setMessages([...next, { role: "assistant", content: answer.reply, places: answer.places }]);
    } catch (failure) {
      setError(toApiError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat no-print">
      {open && (
        <section className="chat__panel" role="dialog" aria-label="Travel assistant">
          <header className="chat__header">
            <strong>TripSathi assistant</strong>
            <button type="button" className="chat__close" onClick={() => setOpen(false)} aria-label="Close the assistant">
              <FiX aria-hidden="true" />
            </button>
          </header>

          <div className="chat__body" aria-live="polite">
            <p className="chat__bubble chat__bubble--bot">{GREETING}</p>

            {messages.length === 0 && (
              <div className="chat__starters">
                {STARTERS.map((line) => (
                  <button key={line} type="button" className="chat__chip" onClick={() => send(line)}>
                    {line}
                  </button>
                ))}
              </div>
            )}

            {messages.map((message, index) => (
              <div key={index} className={`chat__row chat__row--${message.role}`}>
                <p className={`chat__bubble chat__bubble--${message.role === "user" ? "me" : "bot"}`}>{message.content}</p>
                {message.places?.length > 0 && (
                  <div className="chat__places">
                    {message.places.map((place) => (
                      <span key={place.slug} className="chat__place">
                        <Link to={`/destinations/${place.slug}`} onClick={() => setOpen(false)}>
                          {place.name}
                        </Link>
                        <Link to={`${planPath}?destination=${place.slug}`} onClick={() => setOpen(false)}>
                          Plan this
                        </Link>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {busy && <p className="chat__bubble chat__bubble--bot chat__typing">Thinking...</p>}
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
              placeholder="Ask about Nepal..."
              aria-label="Your question"
            />
            <button type="submit" className="chat__send" disabled={busy || !draft.trim()} aria-label="Send">
              <FiSend aria-hidden="true" />
            </button>
          </form>
          <p className="chat__note">AI can make mistakes. Costs are estimates. Check details before you travel.</p>
        </section>
      )}

      {!open && (
        <button type="button" className="chat__launcher" onClick={() => setOpen(true)} aria-label="Ask the travel assistant">
          <FiMessageCircle aria-hidden="true" />
          <span>Ask</span>
        </button>
      )}
    </div>
  );
}
