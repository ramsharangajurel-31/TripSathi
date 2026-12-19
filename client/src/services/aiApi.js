import { getLang } from "../i18n/lang";
import api from "./api";

// The AI assistant. The key lives on the server only; the browser never sees it.

/** { enabled: boolean }: false when the site owner has not set up an AI key. */
export const fetchAiStatus = async (signal) => (await api.get("/ai/status", { signal })).data.data;

/** Reads a trip described in words. Resolves to { form, understood[], questions[] }. */
export const extractTripRequest = async (text) => (await api.post("/ai/extract", { text }, { timeout: 45000 })).data.data;

/**
 * One reply from the travel assistant. Resolves to { reply, places: [{ slug, name }] }.
 * With a `tripId` (signed-in only) the assistant answers about that saved trip and
 * also returns { tripAware: true, toolsUsed: [names] }. Only the id is sent.
 */
export const chatRequest = async (messages, tripId) =>
  (
    await api.post(
      "/ai/chat",
      { messages, ...(tripId && { tripId }), ...(getLang() === "ne" && { language: "ne" }) },
      { timeout: 60000 }
    )
  ).data.data;
