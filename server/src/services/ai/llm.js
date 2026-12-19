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
async function callOpenAiCompatible({ system, messages, maxTokens, json, fetchImpl, meta }) {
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
  noteUsage(meta, data?.usage?.prompt_tokens, data?.usage?.completion_tokens);
  return String(data?.choices?.[0]?.message?.content ?? "").trim();
}

// ---- Anthropic (Claude) ----
async function callAnthropic({ system, messages, maxTokens, fetchImpl, meta }) {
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
  noteUsage(meta, data?.usage?.input_tokens, data?.usage?.output_tokens);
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
export async function callModel({ system, messages, maxTokens = 600, json = false, fetchImpl = fetch, meta }) {
  if (!env.ai.enabled) {
    throw fail(503, "AI_NOT_CONFIGURED", "The AI assistant is not switched on for this site.");
  }
  const call = env.ai.provider === "anthropic" ? callAnthropic : callOpenAiCompatible;
  return call({ system, messages, maxTokens, json, fetchImpl, meta });
}

// ---------- Token counts ----------

const count = (value) => (Number.isFinite(value) && value >= 0 ? Math.round(value) : 0);

/** Adds the provider's token counts to `meta` ({ inputTokens, outputTokens, calls }), when it gave any. */
export function noteUsage(meta, inputTokens, outputTokens) {
  if (!meta) return;
  meta.calls = (meta.calls ?? 0) + 1;
  meta.inputTokens = (meta.inputTokens ?? 0) + count(inputTokens);
  meta.outputTokens = (meta.outputTokens ?? 0) + count(outputTokens);
}

// ---------- One step of a conversation that may use tools ----------
//
// Messages here use one neutral shape, converted for each provider:
//   { role: "user" | "assistant", content }
//   { role: "assistant", content, toolCalls: [{ id, name, args }] }
//   { role: "tool", toolCallId, name, content }
// tools: [{ name, description, parameters (JSON schema) }]
// Resolves to { text, toolCalls: [{ id, name, args }] }.

const safeJson = (text) => {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};

export function toOpenAiMessages(system, messages) {
  const out = [{ role: "system", content: system }];
  for (const message of messages) {
    if (message.role === "tool") {
      out.push({ role: "tool", tool_call_id: message.toolCallId, content: message.content });
    } else if (message.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: { name: call.name, arguments: JSON.stringify(call.args ?? {}) },
        })),
      });
    } else {
      out.push({ role: message.role, content: message.content });
    }
  }
  return out;
}

export function toAnthropicMessages(messages) {
  const out = [];
  for (const message of messages) {
    if (message.role === "tool") {
      const block = { type: "tool_result", tool_use_id: message.toolCallId, content: message.content };
      const last = out[out.length - 1];
      if (last?.role === "user" && Array.isArray(last.content)) last.content.push(block);
      else out.push({ role: "user", content: [block] });
    } else if (message.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: [
          ...(message.content ? [{ type: "text", text: message.content }] : []),
          ...message.toolCalls.map((call) => ({ type: "tool_use", id: call.id, name: call.name, input: call.args ?? {} })),
        ],
      });
    } else {
      out.push({ role: message.role, content: message.content });
    }
  }
  return out;
}

async function stepOpenAi({ system, messages, tools, maxTokens, fetchImpl, meta }) {
  const url = `${env.ai.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const body = {
    model: env.ai.model,
    max_tokens: maxTokens + 1500,
    messages: toOpenAiMessages(system, messages),
    tools: tools.map((tool) => ({ type: "function", function: { name: tool.name, description: tool.description, parameters: tool.parameters } })),
  };
  const response = await send(url, { authorization: `Bearer ${env.ai.apiKey}` }, body, fetchImpl);
  checkStatus(response);
  const data = await response.json();
  noteUsage(meta, data?.usage?.prompt_tokens, data?.usage?.completion_tokens);
  const message = data?.choices?.[0]?.message ?? {};
  return {
    text: String(message.content ?? "").trim(),
    toolCalls: (Array.isArray(message.tool_calls) ? message.tool_calls : [])
      .filter((call) => call?.function?.name)
      .map((call, index) => ({ id: String(call.id ?? `call-${index}`), name: call.function.name, args: safeJson(call.function.arguments) })),
  };
}

async function stepAnthropic({ system, messages, tools, maxTokens, fetchImpl, meta }) {
  const response = await send(
    ANTHROPIC_URL,
    { "x-api-key": env.ai.apiKey, "anthropic-version": "2023-06-01" },
    {
      model: env.ai.model,
      max_tokens: maxTokens,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: toAnthropicMessages(messages),
      tools: tools.map((tool) => ({ name: tool.name, description: tool.description, input_schema: tool.parameters })),
    },
    fetchImpl
  );
  checkStatus(response);
  const data = await response.json();
  noteUsage(meta, data?.usage?.input_tokens, data?.usage?.output_tokens);
  const blocks = Array.isArray(data.content) ? data.content : [];
  return {
    text: blocks.filter((block) => block.type === "text").map((block) => block.text).join("\n").trim(),
    toolCalls: blocks
      .filter((block) => block.type === "tool_use" && block.name)
      .map((block) => ({ id: String(block.id), name: block.name, args: block.input && typeof block.input === "object" ? block.input : {} })),
  };
}

/** One model step with tools, for whichever provider is set in .env. */
export async function callModelStep({ system, messages, tools, maxTokens = 600, fetchImpl = fetch, meta }) {
  if (!env.ai.enabled) {
    throw fail(503, "AI_NOT_CONFIGURED", "The AI assistant is not switched on for this site.");
  }
  const step = env.ai.provider === "anthropic" ? stepAnthropic : stepOpenAi;
  return step({ system, messages, tools, maxTokens, fetchImpl, meta });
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
