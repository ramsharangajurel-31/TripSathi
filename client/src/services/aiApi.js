import api from "./api";

// The AI assistant. The key lives on the server only; the browser never sees it.

/** { enabled: boolean }: false when the site owner has not set up an AI key. */
export const fetchAiStatus = async (signal) => (await api.get("/ai/status", { signal })).data.data;

/** Reads a trip described in words. Resolves to { form, understood[], questions[] }. */
export const extractTripRequest = async (text) => (await api.post("/ai/extract", { text }, { timeout: 45000 })).data.data;

/** One reply from the travel assistant. Resolves to { reply, places: [{ slug, name }] }. */
export const chatRequest = async (messages) => (await api.post("/ai/chat", { messages }, { timeout: 45000 })).data.data;
