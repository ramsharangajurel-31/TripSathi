import { z } from "zod";

import { NOTIFICATION_TYPES } from "../constants.js";
import { flagParam, pagingShape } from "./common.js";

export const notificationListQuery = z.strictObject({
  ...pagingShape(),
  read: flagParam.optional(),
  type: z.enum(NOTIFICATION_TYPES).optional(),
});

// Any text is accepted here on purpose: a malformed id and a missing
// notification must get the SAME 404 (decided in the service).
export const notificationIdParams = z.strictObject({ id: z.string().min(1).max(100) });