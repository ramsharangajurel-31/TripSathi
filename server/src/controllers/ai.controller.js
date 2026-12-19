import { aiEnabled } from "../services/ai/llm.js";
import { chatReply } from "../services/ai/chat.js";
import { extractRequirements } from "../services/ai/requirements.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const aiStatus = (req, res) => sendSuccess(res, { enabled: aiEnabled() });

export const extract = asyncHandler(async (req, res) => {
  sendSuccess(res, await extractRequirements(req.valid.body.text));
});

export const chat = asyncHandler(async (req, res) => {
  sendSuccess(res, await chatReply(req.valid.body.messages));
});
