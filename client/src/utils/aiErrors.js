// What an AI error code means, in plain words for the administrator.
// The codes are the ones the server records (see server/src/services/ai/llm.js).

const MEANINGS = {
  AI_KEY_REJECTED: {
    meaning: "The AI provider rejected the server's key.",
    action: "Check that the key and model settings on the server are correct and the key is still valid.",
  },
  AI_BUSY: {
    meaning: "The provider said it was too busy, or a usage limit was reached (free plans have limits).",
    action: "Wait and try again, or check the provider's usage limits.",
  },
  AI_TIMEOUT: {
    meaning: "The provider took too long to answer.",
    action: "Usually temporary. If it repeats, try a faster model.",
  },
  AI_UNAVAILABLE: {
    meaning: "The provider could not be reached or returned an unexpected error.",
    action: "Check the server's internet connection and the provider's status page.",
  },
  AI_NOT_CONFIGURED: {
    meaning: "The assistant is not switched on for this site.",
    action: "Set the AI provider, model and key on the server.",
  },
};

/** { meaning, action } for a recorded error code. An unknown code is shown as it is. */
export function explainAiError(code) {
  return MEANINGS[code] ?? { meaning: `Unexpected error (${code || "no code"}).`, action: "Look at the server log for details." };
}
