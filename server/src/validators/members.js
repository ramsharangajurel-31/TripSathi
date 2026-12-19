import { z } from "zod";

import { COMMENT_MAX_LENGTH, MEMBER_ROLES } from "../constants.js";
import { emailField } from "./auth.js";

const role = z.enum(MEMBER_ROLES);
// Any text: a bad id and an unknown one must get the same 404 from the service.
const anyId = z.string().min(1).max(100);

export const inviteBody = z.strictObject({ email: emailField, role });
export const memberRoleBody = z.strictObject({ role });
export const commentBody = z.strictObject({
  text: z.string().trim().min(1, "Write a comment.").max(COMMENT_MAX_LENGTH, `A comment can be at most ${COMMENT_MAX_LENGTH} characters.`),
});

export const tripMemberParams = z.strictObject({ id: anyId, userId: anyId });
export const tripInviteParams = z.strictObject({ id: anyId, inviteId: anyId });
export const tripCommentParams = z.strictObject({ id: anyId, commentId: anyId });
export const inviteParams = z.strictObject({ inviteId: anyId });
