import { aiEnabled } from "../services/ai/llm.js";
import { chatReply, tripChatReply } from "../services/ai/chat.js";
import { extractRequirements } from "../services/ai/requirements.js";
import { withUsage } from "../services/ai/usage.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { unauthorized } from "../utils/httpError.js";

export const aiStatus = (req, res) => sendSuccess(res, { enabled: aiEnabled() });

export const extract = asyncHandler(async (req, res) => {
  const result = await withUsage({ feature: "extract", userId: req.user?._id }, (meta) => extractRequirements(req.valid.body.text, { meta }));
  sendSuccess(res, result);
});

// Saved preferences go to the assistant only for a signed-in traveller who has not turned it off.
const preferencesFor = (user) => {
  if (!user || user.aiPersonalization === false) return null;
  const saved = user.travelPreferences;
  return saved ? { interests: saved.interests, budgetCategory: saved.budgetCategory, accommodation: saved.accommodation, transport: saved.transport, intensity: saved.intensity, pace: saved.pace } : null;
};

export const chat = asyncHandler(async (req, res) => {
  const { messages, tripId, language } = req.valid.body;
  const preferences = preferencesFor(req.user);

  // A trip chat reads the traveller's own trip, so it needs sign-in. The trip id is
  // checked against the signed-in owner inside tripChatReply; the browser sends no trip content.
  if (tripId) {
    if (!req.user) throw unauthorized("Sign in to ask about your trip.", "NOT_AUTHENTICATED");
    const result = await withUsage({ feature: "trip-chat", userId: req.user._id }, (meta) =>
      tripChatReply(messages, { userId: req.user._id, tripId, meta, language, preferences })
    );
    return sendSuccess(res, result);
  }

  sendSuccess(res, await withUsage({ feature: "chat", userId: req.user?._id }, (meta) => chatReply(messages, { meta, language, preferences })));
});
