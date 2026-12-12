import api from "./api";

// Calls to /api/notifications. The server creates notifications (welcome,
// trip created, over budget...); the browser only reads and manages them.

/** The newest 100 notifications, plus the true unread count from the server. */
export async function fetchNotifications() {
  const response = await api.get("/notifications", { params: { page: 1, limit: 100 } });

  return {
    items: response.data.data,
    unreadCount: response.data.meta?.unreadCount ?? 0,
  };
}

export const markReadRequest = async (id) => (await api.patch(`/notifications/${id}/read`)).data.data;

export const markAllReadRequest = async () => (await api.patch("/notifications/read-all")).data.data;

export const deleteNotificationRequest = async (id) => {
  await api.delete(`/notifications/${id}`);
};