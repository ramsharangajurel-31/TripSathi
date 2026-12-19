import * as comments from "../services/comments.service.js";
import * as members from "../services/members.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listMembers = asyncHandler(async (req, res) => {
  sendSuccess(res, await members.listMembers(req.user._id, req.valid.params.id));
});

export const inviteMember = asyncHandler(async (req, res) => {
  sendSuccess(res, await members.inviteMember(req.user, req.valid.params.id, req.valid.body), { status: 201 });
});

export const cancelInvitation = asyncHandler(async (req, res) => {
  const { id, inviteId } = req.valid.params;
  sendSuccess(res, await members.cancelInvitation(req.user._id, id, inviteId));
});

export const setMemberRole = asyncHandler(async (req, res) => {
  const { id, userId } = req.valid.params;
  sendSuccess(res, await members.setMemberRole(req.user._id, id, userId, req.valid.body.role));
});

export const removeMember = asyncHandler(async (req, res) => {
  const { id, userId } = req.valid.params;
  sendSuccess(res, await members.removeMember(req.user._id, id, userId));
});

export const leaveTrip = asyncHandler(async (req, res) => {
  sendSuccess(res, await members.leaveTrip(req.user._id, req.valid.params.id));
});

export const listComments = asyncHandler(async (req, res) => {
  sendSuccess(res, { items: await comments.listComments(req.user._id, req.valid.params.id) });
});

export const addComment = asyncHandler(async (req, res) => {
  sendSuccess(res, await comments.addComment(req.user._id, req.valid.params.id, req.valid.body.text), { status: 201 });
});

export const deleteComment = asyncHandler(async (req, res) => {
  const { id, commentId } = req.valid.params;
  sendSuccess(res, await comments.deleteComment(req.user._id, id, commentId));
});

// ---- The signed-in person's own invitations and shared trips (under /users) ----

export const myInvitations = asyncHandler(async (req, res) => {
  sendSuccess(res, await members.listMyInvitations(req.user));
});

export const acceptInvitation = asyncHandler(async (req, res) => {
  sendSuccess(res, await members.acceptInvitation(req.user, req.valid.params.inviteId));
});

export const declineInvitation = asyncHandler(async (req, res) => {
  sendSuccess(res, await members.declineInvitation(req.user, req.valid.params.inviteId));
});

export const sharedWithMe = asyncHandler(async (req, res) => {
  sendSuccess(res, { items: await members.listSharedWithMe(req.user._id) });
});
