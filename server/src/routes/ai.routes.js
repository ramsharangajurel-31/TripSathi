import { Router } from "express";

import { aiStatus, chat, extract } from "../controllers/ai.controller.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { chatBody, extractBody } from "../validators/ai.js";

/**
 * The AI assistant. Open to visitors (the home page has the chat), but limited
 * per connection because every call costs money. /status lets the site hide
 * the AI features when no key is configured.
 */
export function createAiRouter(limiters) {
  const router = Router();

  router.use(noStore);
  router.get("/status", aiStatus);
  router.post("/extract", limiters.ai, validate({ body: extractBody }), extract);
  router.post("/chat", limiters.ai, validate({ body: chatBody }), chat);

  return router;
}
