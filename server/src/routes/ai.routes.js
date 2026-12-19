import { Router } from "express";

import { aiStatus, chat, extract } from "../controllers/ai.controller.js";
import { optionalAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { chatBody, extractBody } from "../validators/ai.js";

/**
 * The AI assistant. Open to visitors (the home page has the chat), but every call
 * costs money, so visitors get a small hourly allowance per IP address and
 * signed-in users a larger one per account (see authRateLimiters.js). /status lets the site hide
 * the AI features when no key is configured.
 */
export function createAiRouter(limiters) {
  const router = Router();

  router.use(noStore);
  router.get("/status", aiStatus);
  router.post("/extract", optionalAuth, limiters.aiExtract, validate({ body: extractBody }), extract);
  router.post("/chat", optionalAuth, limiters.aiChat, validate({ body: chatBody }), chat);

  return router;
}
