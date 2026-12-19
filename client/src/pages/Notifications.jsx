import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { FiBell, FiCheckCircle } from "react-icons/fi";

import PageHeader from "../components/common/PageHeader";
import EmptyState from "../components/common/EmptyState";
import ErrorState from "../components/common/ErrorState";
import SkeletonLoader from "../components/common/SkeletonLoader";
import ConfirmDialog from "../components/common/ConfirmDialog";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import NotificationItem from "../components/dashboard/NotificationItem";
import useNotifications from "../hooks/useNotifications";
import usePageTitle from "../hooks/usePageTitle";
import classNames from "../utils/classNames";
import { DASHBOARD_PATHS } from "../data/dashboardData";
import useT from "../hooks/useT";

/**
 * Notifications page: filter (All / Unread), mark as read, mark all as read
 * and delete with confirmation. Data and actions come from useNotifications
 * (the server).
 */
export default function Notifications() {
  const { t } = useT();
  usePageTitle(t("Notifications"));

  const {
    notifications,
    unreadCount,
    loading,
    error,
    reload,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();

  const [filter, setFilter] = useState("all");
  const [pendingDelete, setPendingDelete] = useState(null);

  const visible = useMemo(
    () =>
      filter === "unread"
        ? notifications.filter((item) => !item.read)
        : notifications,
    [notifications, filter]
  );

  const filters = [
    { id: "all", label: "All", count: notifications.length },
    { id: "unread", label: "Unread", count: unreadCount },
  ];

  const handleMarkRead = async (id) => {
    const result = await markAsRead(id);
    if (!result.ok) toast.error(result.error);
  };

  const handleMarkAll = async () => {
    const result = await markAllAsRead();
    if (result.ok) toast.success(t("All notifications marked as read."));
    else toast.error(result.error);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);

    const result = await deleteNotification(target.id);
    if (result.ok) toast.info(t("Notification deleted."));
    else toast.error(result.error);
  };

  // A failed background refresh must not hide a list that is already shown.
  const showLoading = loading && notifications.length === 0;
  const showError = Boolean(error) && notifications.length === 0;

  return (
    <>
      <PageHeader
        title={t("Notifications")}
        subtitle={
          unreadCount > 0
            ? `You have ${unreadCount} unread ${
                unreadCount === 1 ? "notification" : "notifications"
              }.`
            : "You are all caught up."
        }
        breadcrumbs={[
          { label: "Dashboard", to: DASHBOARD_PATHS.home },
          { label: "Notifications" },
        ]}
        actions={
          notifications.length > 0 && (
            <Button
              variant="secondary"
              leftIcon={<FiCheckCircle />}
              onClick={handleMarkAll}
              disabled={unreadCount === 0}
            >{t("Mark all as read")}</Button>
          )
        }
      />

      {showLoading ? (
        <SkeletonLoader variant="list" rows={4} />
      ) : showError ? (
        <ErrorState
          title={t("Could not load your notifications")}
          message={error.message}
          onRetry={reload}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={<FiBell />}
          title={t("No notifications")}
          message={t("Updates about your trips, budgets and tips will appear here.")}
          actionLabel="Create a trip"
          actionTo={DASHBOARD_PATHS.createTrip}
        />
      ) : (
        <>
          <div className="filter-tabs" role="group" aria-label={t("Filter notifications")}>
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                className={classNames("filter-tab", filter === item.id && "is-active")}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {t(item.label)}
                <span className="filter-tab__count">{item.count}</span>
              </button>
            ))}
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            Showing {visible.length}{" "}
            {visible.length === 1 ? "notification" : "notifications"}
          </p>

          {visible.length === 0 ? (
            <EmptyState
              icon={<FiCheckCircle />}
              title={t("No unread notifications")}
              message={t("You have read everything. Nice work.")}
              actionLabel="Show all notifications"
              onAction={() => setFilter("all")}
            />
          ) : (
            <Card padded={false}>
              <ul className="notification-list">
                {visible.map((item) => (
                  <li key={item.id}>
                    <NotificationItem
                      notification={item}
                      onMarkRead={handleMarkRead}
                      onDelete={setPendingDelete}
                    />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title={t("Delete this notification?")}
        message={t("It will be removed from your list. This cannot be undone.")}
        confirmLabel={t("Delete")}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}