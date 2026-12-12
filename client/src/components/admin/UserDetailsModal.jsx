import { FiTrash2, FiUserCheck, FiUserX } from "react-icons/fi";

import Modal from "../common/Modal";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import { ROLES, USER_STATUS } from "../../data/demoUsers";
import { formatDate, toISODate } from "../../utils/formatDate";
import getInitials from "../../utils/getInitials";

function Row({ label, children }) {
  return (
    <div className="info-list__row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const dateText = (value) => (value ? formatDate(toISODate(new Date(value))) : "Never");

/**
 * Read-only view of one account, with the status and delete actions.
 * Only the NUMBER of trips is shown: trips are private, even from administrators.
 *
 * Props
 *  user          the account (without its password), with `tripCount`
 *  isSelf        true for the signed-in administrator's own account
 *  busy          true while a change is being saved (buttons are disabled)
 *  onActivate    function(): sets the account active
 *  onDeactivate  function(): the page asks for confirmation first
 *  onDelete      function(): the page asks for confirmation first
 *  onClose       function()
 */
export default function UserDetailsModal({
  user,
  isSelf,
  busy = false,
  onActivate,
  onDeactivate,
  onDelete,
  onClose,
}) {
  const isActive = user.status === USER_STATUS.active;
  const isAdmin = user.role === ROLES.admin;
  const locked = isSelf || busy;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="User details"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {isActive ? (
            <Button variant="secondary" leftIcon={<FiUserX />} onClick={onDeactivate} disabled={locked}>
              Deactivate
            </Button>
          ) : (
            <Button leftIcon={<FiUserCheck />} onClick={onActivate} disabled={locked} loading={busy}>
              Activate
            </Button>
          )}
          <Button variant="outline-danger" leftIcon={<FiTrash2 />} onClick={onDelete} disabled={locked || isAdmin}>
            Delete
          </Button>
        </>
      }
    >
      <div className="account-summary__top" style={{ marginBottom: "1.25rem", paddingBottom: "1.25rem" }}>
        <span className="avatar avatar--lg" aria-hidden="true">
          {getInitials(user.fullName)}
        </span>
        <h3 className="account-summary__name">{user.fullName}</h3>
        <p className="account-summary__email">{user.email}</p>
        <div className="review-tags" style={{ justifyContent: "center", marginTop: "0.75rem" }}>
          <Badge variant={isAdmin ? "primary" : "neutral"}>{isAdmin ? "Administrator" : "Traveler"}</Badge>
          <Badge variant={isActive ? "success" : "danger"}>{isActive ? "Active" : "Inactive"}</Badge>
          {isSelf && <Badge variant="info">You</Badge>}
        </div>
      </div>

      {isSelf && (
        <p className="wizard__note" style={{ marginTop: 0, marginBottom: "1rem" }}>
          This is your own account, so it can&apos;t be deactivated or deleted from here.
        </p>
      )}
      {isAdmin && !isSelf && (
        <p className="wizard__note" style={{ marginTop: 0, marginBottom: "1rem" }}>
          An administrator account can be deactivated, but not deleted.
        </p>
      )}

      <dl className="info-list">
        <Row label="Phone">{user.phone || "Not set"}</Row>
        <Row label="Location">{user.location || "Not set"}</Row>
        <Row label="Member since">{dateText(user.createdAt)}</Row>
        <Row label="Last sign-in">{dateText(user.lastLoginAt)}</Row>
        <Row label="Trips created">{user.tripCount ?? 0}</Row>
      </dl>
    </Modal>
  );
}
