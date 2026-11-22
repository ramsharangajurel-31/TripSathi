import { Router } from "express";

import { list, markAllRead, markRead, remove, unreadCount } from "../controllers/notifications.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { notificationIdParams, notificationListQuery } from "../validators/notifications.js";

// Every route needs a signed-in user, and only ever touches their own notifications.
const router = Router();

router.use(requireAuth, noStore);

router.get("/", validate({ query: notificationListQuery }), list);
router.get("/unread-count", unreadCount);
router.patch("/read-all", markAllRead);
router.patch("/:id/read", validate({ params: notificationIdParams }), markRead);
router.delete("/:id", validate({ params: notificationIdParams }), remove);

export default router;