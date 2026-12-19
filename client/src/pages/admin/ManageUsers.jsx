import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { FiEye, FiShield, FiTrash2, FiUserCheck, FiUserX, FiUsers } from "react-icons/fi";

import PageHeader from "../../components/common/PageHeader";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import ErrorState from "../../components/common/ErrorState";
import SkeletonLoader from "../../components/common/SkeletonLoader";
import AdminStats from "../../components/admin/AdminStats";
import DataTable from "../../components/admin/DataTable";
import UserDetailsModal from "../../components/admin/UserDetailsModal";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import useAuth from "../../hooks/useAuth";
import useManagedUsers from "../../hooks/useManagedUsers";
import usePageTitle from "../../hooks/usePageTitle";
import { ADMIN_PATHS } from "../../data/adminNavigation";
import { ROLES, USER_STATUS } from "../../data/demoUsers";
import { formatDate, toISODate } from "../../utils/formatDate";
import getInitials from "../../utils/getInitials";

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const joinedText = (user) => formatDate(toISODate(new Date(user.createdAt)));

/**
 * Admin page: list, search, filter, view, activate, deactivate and delete
 * accounts. It works on the real accounts through the server, so a change
 * takes effect for real: a deactivated person is signed out at once.
 */
export default function ManageUsers() {
  usePageTitle("Manage users");

  const { user: currentUser } = useAuth();
  const { users, loading, error, reload, setUserStatus, deleteUser } = useManagedUsers();

  const [viewingId, setViewingId] = useState(null);
  const [pending, setPending] = useState(null); // { type: "deactivate" | "delete", user }
  const [busy, setBusy] = useState(false);

  const isSelf = (user) => Boolean(currentUser) && currentUser.id === user.id;
  const viewing = users.find((user) => user.id === viewingId);

  // ---------- Statistics ----------
  const counts = useMemo(() => {
    const active = users.filter((user) => user.status === USER_STATUS.active).length;
    const administrators = users.filter((user) => user.role === ROLES.admin).length;
    return { active, inactive: users.length - active, administrators };
  }, [users]);

  const stats = [
    { id: "total", label: "Total users", value: users.length, icon: <FiUsers /> },
    { id: "active", label: "Active", value: counts.active, icon: <FiUserCheck /> },
    { id: "inactive", label: "Inactive", value: counts.inactive, icon: <FiUserX /> },
    { id: "admins", label: "Administrators", value: counts.administrators, icon: <FiShield /> },
  ];

  // ---------- Actions ----------
  const activate = async (user) => {
    setBusy(true);
    const result = await setUserStatus(user.id, USER_STATUS.active);
    setBusy(false);

    if (result.ok) toast.success(`${user.fullName} is active again.`);
    else toast.error(result.error);
  };

  const handleConfirm = async () => {
    if (!pending) return;
    const { type, user } = pending;

    setBusy(true);
    if (type === "deactivate") {
      const result = await setUserStatus(user.id, USER_STATUS.inactive);
      if (result.ok) toast.success(`${user.fullName} was deactivated and signed out.`);
      else toast.error(result.error);
    } else {
      const result = await deleteUser(user.id);
      if (result.ok) {
        if (viewingId === user.id) setViewingId(null);
        toast.info(
          `${user.fullName} was deleted${
            result.removedTrips > 0 ? `, with ${plural(result.removedTrips, "trip", "trips")}` : ""
          }.`
        );
      } else {
        toast.error(result.error);
      }
    }
    setBusy(false);
    setPending(null);
  };

  // ---------- Table ----------
  const columns = [
    {
      key: "name",
      label: "User",
      rowHeader: true,
      sortable: true,
      sortValue: (row) => row.fullName.toLowerCase(),
      render: (row) => (
        <div className="table__cell-main">
          <span className="avatar" aria-hidden="true">
            {getInitials(row.fullName)}
          </span>
          <div>
            <p className="cell-title">
              {row.fullName} {isSelf(row) && <Badge variant="info">You</Badge>}
            </p>
            <p className="cell-sub">{row.email}</p>
          </div>
        </div>
      ),
    },
    { key: "phone", label: "Phone", render: (row) => row.phone || "—" },
    {
      key: "role",
      label: "Role",
      sortable: true,
      render: (row) => (
        <Badge variant={row.role === ROLES.admin ? "primary" : "neutral"}>
          {row.role === ROLES.admin ? "Administrator" : "Traveler"}
        </Badge>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (row) => (
        <Badge variant={row.status === USER_STATUS.active ? "success" : "danger"}>
          {row.status === USER_STATUS.active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    { key: "tripCount", label: "Trips", sortable: true },
    { key: "createdAt", label: "Joined", sortable: true, render: (row) => joinedText(row) },
    {
      key: "actions",
      label: "Actions",
      hideLabel: true,
      render: (row) => {
        const self = isSelf(row);
        const active = row.status === USER_STATUS.active;
        const isAdmin = row.role === ROLES.admin;

        return (
          <div className="table__actions">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onClick={() => setViewingId(row.id)}
              aria-label={`View ${row.fullName}`}
            >
              <FiEye aria-hidden="true" />
            </Button>

            {active ? (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                disabled={self || busy}
                title={self ? "You cannot deactivate your own account" : undefined}
                onClick={() => setPending({ type: "deactivate", user: row })}
                aria-label={
                  self
                    ? `Deactivate ${row.fullName} (not available for your own account)`
                    : `Deactivate ${row.fullName}`
                }
              >
                <FiUserX aria-hidden="true" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                disabled={busy}
                onClick={() => activate(row)}
                aria-label={`Activate ${row.fullName}`}
              >
                <FiUserCheck aria-hidden="true" />
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              iconOnly
              disabled={self || isAdmin || busy}
              title={
                self
                  ? "You cannot delete your own account"
                  : isAdmin
                    ? "An administrator account cannot be deleted"
                    : undefined
              }
              onClick={() => setPending({ type: "delete", user: row })}
              aria-label={
                self || isAdmin
                  ? `Delete ${row.fullName} (not available for this account)`
                  : `Delete ${row.fullName}`
              }
            >
              <FiTrash2 aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  const filters = [
    {
      id: "role",
      label: "Role",
      options: [
        { value: ROLES.user, label: "Traveler" },
        { value: ROLES.admin, label: "Administrator" },
      ],
      match: (row, value) => row.role === value,
    },
    {
      id: "status",
      label: "Status",
      options: [
        { value: USER_STATUS.active, label: "Active" },
        { value: USER_STATUS.inactive, label: "Inactive" },
      ],
      match: (row, value) => row.status === value,
    },
  ];

  const exportColumns = [
    { label: "Name", value: (row) => row.fullName },
    { label: "Email", value: (row) => row.email },
    { label: "Phone", value: (row) => row.phone },
    { label: "Location", value: (row) => row.location },
    { label: "Role", value: (row) => row.role },
    { label: "Status", value: (row) => row.status },
    { label: "Email confirmed", value: (row) => (row.emailVerifiedAt ? "yes" : "no") },
    { label: "Joined", value: (row) => joinedText(row) },
  ];

  // ---------- Confirmation text ----------
  const isDelete = pending?.type === "delete";
  const showLoading = loading && users.length === 0;
  const showError = Boolean(error) && users.length === 0;

  return (
    <>
      <PageHeader
        title="Manage users"
        subtitle="Registered accounts. Changes here take effect immediately."
        breadcrumbs={[{ label: "Admin", to: ADMIN_PATHS.home }, { label: "Users" }]}
      />

      {showLoading ? (
        <SkeletonLoader variant="list" rows={5} />
      ) : showError ? (
        <ErrorState title="Could not load the users" message={error.message} onRetry={reload} />
      ) : (
        <>
          <AdminStats stats={stats} />

          <DataTable
            caption="Registered users"
            columns={columns}
            rows={users}
            getSearchText={(row) => `${row.fullName} ${row.email} ${row.phone || ""} ${row.location || ""}`}
            searchLabel="Search users"
            searchPlaceholder="Search by name, email or phone"
            filters={filters}
            exportFile="users"
            exportColumns={exportColumns}
            initialSort={{ key: "name", direction: "asc" }}
            pageSize={10}
            itemLabel="users"
            emptyState={{
              icon: <FiUsers />,
              title: "No users",
              message: "Registered accounts will appear here.",
            }}
          />

          <p className="cost-notes">
            <span>
              Deactivating an account stops that person from signing in and ends their open sessions at once.
              Deleting an account also removes its trips and notifications, and cannot be undone.{" "}
            </span>
            <span>
              You cannot deactivate or delete your own account, and an administrator account cannot be deleted. Trips
              are private: only their number is shown here.
            </span>
          </p>
        </>
      )}

      {viewing && (
        <UserDetailsModal
          key={viewing.id}
          user={viewing}
          isSelf={isSelf(viewing)}
          busy={busy}
          onActivate={() => activate(viewing)}
          onDeactivate={() => setPending({ type: "deactivate", user: viewing })}
          onDelete={() => setPending({ type: "delete", user: viewing })}
          onClose={() => setViewingId(null)}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pending)}
        variant={isDelete ? "danger" : "warning"}
        loading={busy}
        title={isDelete ? "Delete this user?" : "Deactivate this user?"}
        message={
          pending
            ? isDelete
              ? `${pending.user.fullName} (${pending.user.email}) will be deleted together with ${plural(
                  pending.user.tripCount ?? 0,
                  "trip",
                  "trips"
                )} and all notifications. This cannot be undone.`
              : `${pending.user.fullName} will no longer be able to sign in, and will be signed out if they are signed in now. You can activate the account again at any time.`
            : ""
        }
        confirmLabel={isDelete ? "Delete user" : "Deactivate"}
        onConfirm={handleConfirm}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
