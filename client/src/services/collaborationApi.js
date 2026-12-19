import api from "./api";

// Calls for sharing a trip with other people: /api/trips/:id/members and
// /comments, plus the signed-in person's own /api/users/invitations and
// /api/users/shared-trips. The server decides who may do what.

const trip = (id) => `/trips/${encodeURIComponent(id)}`;
const data = (response) => response.data.data;

export const fetchMembers = async (id) => data(await api.get(`${trip(id)}/members`));
export const inviteMemberRequest = async (id, body) => data(await api.post(`${trip(id)}/members/invitations`, body));
export const cancelInviteRequest = async (id, inviteId) => data(await api.delete(`${trip(id)}/members/invitations/${encodeURIComponent(inviteId)}`));
export const setMemberRoleRequest = async (id, userId, role) => data(await api.patch(`${trip(id)}/members/${encodeURIComponent(userId)}`, { role }));
export const removeMemberRequest = async (id, userId) => data(await api.delete(`${trip(id)}/members/${encodeURIComponent(userId)}`));
export const leaveTripRequest = async (id) => data(await api.delete(`${trip(id)}/members/me`));

export const fetchComments = async (id) => data(await api.get(`${trip(id)}/comments`)).items;
export const addCommentRequest = async (id, text) => data(await api.post(`${trip(id)}/comments`, { text }));
export const deleteCommentRequest = async (id, commentId) => data(await api.delete(`${trip(id)}/comments/${encodeURIComponent(commentId)}`));

export const fetchMyInvitations = async () => data(await api.get("/users/invitations"));
export const acceptInvitationRequest = async (inviteId) => data(await api.post(`/users/invitations/${encodeURIComponent(inviteId)}/accept`));
export const declineInvitationRequest = async (inviteId) => data(await api.delete(`/users/invitations/${encodeURIComponent(inviteId)}`));
export const fetchSharedTrips = async () => data(await api.get("/users/shared-trips")).items;
