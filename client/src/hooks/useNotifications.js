import { useCallback, useEffect } from "react";
import { useLocation } from "react-router-dom";

import useResource from "./useResource";
import { toApiError } from "../services/api";
import {
  deleteNotificationRequest,
  fetchNotifications,
  markAllReadRequest,
  markReadRequest,
} from "../services/notificationsApi";
import { createResource } from "../services/resource";
import { registerUserResource } from "../services/userData";

const EMPTY = { items: [], unreadCount: 0 };
const POLL_MS = 60 * 1000;

// One shared list for the whole app (bell, sidebar, dashboard, the page). It
// is forgotten whenever the signed-in user changes.
const notificationsResource = registerUserResource(createResource(fetchNotifications, EMPTY));

// While any component uses the hook, the list is refreshed every minute and
// whenever the browser tab becomes visible again. The first user starts the
// timer and the last one stops it.
let watchers = 0;
let timer = null;

const refreshWhenVisible = () => {
  if (document.visibilityState === "visible") notificationsResource.load(true);
};

function watchNotifications() {
  watchers += 1;

  if (watchers === 1) {
    timer = window.setInterval(refreshWhenVisible, POLL_MS);
    document.addEventListener("visibilitychange", refreshWhenVisible);
  }

  return () => {
    watchers -= 1;

    if (watchers === 0) {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    }
  };
}

// Runs a server action and turns any failure into { ok: false, error }.
async function attempt(action) {
  try {
    await action();
    return { ok: true };
  } catch (failure) {
    return { ok: false, error: toApiError(failure).message };
  }
}

/**
 * The signed-in user's notifications, from the server.
 *
 *   const { notifications, unreadCount, loading, error, reload,
 *           markAsRead, markAllAsRead, deleteNotification } = useNotifications();
 *
 *  notifications       the newest 100, newest first
 *  unreadCount         the server's count of unread notifications (the badge)
 *  markAsRead(id), markAllAsRead(), deleteNotification(id)
 *                      resolve to { ok: true } or { ok: false, error }
 *
 * The server creates the notifications itself (welcome, trip created,
 * what-if copy, over budget). The list is fetched again on every page change,
 * every minute, and when the browser tab is shown again.
 */
export default function useNotifications() {
  const { data, loading, error, reload } = useResource(notificationsResource);
  const { pathname } = useLocation();

  useEffect(() => watchNotifications(), []);

  // A trip was just created or edited? Its notification is already on the
  // server by the time the next page shows.
  useEffect(() => {
    notificationsResource.load(true);
  }, [pathname]);

  const markAsRead = useCallback(
    (id) =>
      attempt(async () => {
        await markReadRequest(id);

        notificationsResource.update((current) => {
          const target = current.items.find((item) => item.id === id);
          const wasUnread = Boolean(target && !target.read);

          return {
            items: current.items.map((item) => (item.id === id ? { ...item, read: true } : item)),
            unreadCount: Math.max(0, current.unreadCount - (wasUnread ? 1 : 0)),
          };
        });
      }),
    []
  );

  const markAllAsRead = useCallback(
    () =>
      attempt(async () => {
        await markAllReadRequest();

        notificationsResource.update((current) => ({
          items: current.items.map((item) => ({ ...item, read: true })),
          unreadCount: 0,
        }));
      }),
    []
  );

  const deleteNotification = useCallback(
    (id) =>
      attempt(async () => {
        await deleteNotificationRequest(id);

        notificationsResource.update((current) => {
          const target = current.items.find((item) => item.id === id);
          const wasUnread = Boolean(target && !target.read);

          return {
            items: current.items.filter((item) => item.id !== id),
            unreadCount: Math.max(0, current.unreadCount - (wasUnread ? 1 : 0)),
          };
        });
      }),
    []
  );

  return {
    notifications: data.items,
    unreadCount: data.unreadCount,
    loading,
    error,
    reload,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  };
}