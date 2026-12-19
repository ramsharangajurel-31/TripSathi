import { env } from "../../config/env.js";
import { HttpError } from "../../utils/httpError.js";

export const aiEnabled = () => env.ai.enabled;

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

const fail = (status, code, message) => new HttpError(status, code, message);

async function send(url, headers, body, fetchImpl) {
  try {
    return await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.ai.timeoutMs),
    });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw fail(504, "AI_TIMEOUT", "The assistant took too long to answer. Please try again.");
    }
    throw fail(502, "AI_UNAVAILABLE", "The assistant could not be reached. Please try again later.");
  }
}

function checkStatus(response) {
  if (response.ok) return;
  if (response.status === 401 || response.status === 403) {
    throw fail(502, "AI_KEY_REJECTED", "The AI key on the server was rejected. The site owner needs to check AI_API_KEY in server/.env.");
  }
  if (response.status === 429) {
    throw fail(502, "AI_BUSY", "The assistant is very busy right now (free plans have limits). Please try again in a minute.");
  }
  throw fail(502, "AI_UNAVAILABLE", "The assistant is not available right now. Please try again later.");
}

// ---- OpenAI-compatible: OpenAI, Groq, Google Gemini, OpenRouter, ... ----
async function callOpenAiCompatible({ system, messages, maxTokens, json, fetchImpl }) {
  const url = `${env.ai.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const headers = { authorization: `Bearer ${env.ai.apiKey}` };
  const body = {
    model: env.ai.model,
    // Reasoning models (such as gpt-oss) spend part of this on thinking before they answer,
    // so leave room for it. It is only a ceiling: short answers cost the same.
    max_tokens: maxTokens + 1500,
    messages: [{ role: "system", content: system }, ...messages],
  };
  if (json) body.response_format = { type: "json_object" };

  let response = await send(url, headers, body, fetchImpl);

  // Some models do not know JSON mode: ask again without it (the prompt already asks for JSON).
  if (json && response.status === 400) {
    delete body.response_format;
    response = await send(url, headers, body, fetchImpl);
  }

  checkStatus(response);
  const data = await response.json();
  return String(data?.choices?.[0]?.message?.content ?? "").trim();
}

// ---- Anthropic (Claude) ----
async function callAnthropic({ system, messages, maxTokens, fetchImpl }) {
  const response = await send(
    ANTHROPIC_URL,
    { "x-api-key": env.ai.apiKey, "anthropic-version": "2023-06-01" },
    {
      model: env.ai.model,
      max_tokens: maxTokens,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages,
    },
    fetchImpl
  );
  checkStatus(response);
  const data = await response.json();
  return (Array.isArray(data.content) ? data.content : [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();
}

/**
 * One question to the language model, whichever provider is set in .env
 * (AI_PROVIDER = "openai" for any OpenAI-compatible service, or "anthropic").
 * Resolves to the reply text. `json: true` asks for a JSON object.
 *
 * Errors become HttpError: 503 when AI is not set up, 502 for a provider problem
 * or a rejected key, 504 for a timeout. The key is never logged or sent to the browser.
 */
export async function callModel({ system, messages, maxTokens = 600, json = false, fetchImpl = fetch }) {
  if (!env.ai.enabled) {
    throw fail(503, "AI_NOT_CONFIGURED", "The AI assistant is not switched on for this site.");
  }
  const call = env.ai.provider === "anthropic" ? callAnthropic : callOpenAiCompatible;
  return call({ system, messages, maxTokens, json, fetchImpl });
}

/** Reads a JSON object out of a model reply, even if it is wrapped in text or a code fence. */
export function parseJsonReply(text) {
  const raw = String(text ?? "");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const value = JSON.parse(raw.slice(start, end + 1));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
