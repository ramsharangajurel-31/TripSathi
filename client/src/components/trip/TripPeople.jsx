import { useCallback, useEffect, useId, useState } from "react";
import { FiLogOut, FiSend, FiUserMinus, FiX } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import ConfirmDialog from "../common/ConfirmDialog";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { DASHBOARD_PATHS } from "../../data/dashboardData";
import { toApiError } from "../../services/api";
import {
  cancelInviteRequest,
  fetchMembers,
  inviteMemberRequest,
  leaveTripRequest,
  removeMemberRequest,
  setMemberRoleRequest,
} from "../../services/collaborationApi";
import useT from "../../hooks/useT";

const ROLES = [
  { value: "viewer", label: "Viewer" },
  { value: "editor", label: "Editor" },
];

/**
 * "People on this trip". The owner invites by email address and chooses who
 * can only look (viewer) or also change the plan (editor). Everyone else sees
 * who is on the trip and can leave. The server enforces every rule.
 */
export default function TripPeople({ trip, role }) {
  const { t } = useT();
  const navigate = useNavigate();
  const isOwner = role === "owner";
  const emailId = useId();
  const roleId = useId();

  const [people, setPeople] = useState(null);
  const [failed, setFailed] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("viewer");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [leaving, setLeaving] = useState(false);

  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let current = true;
    fetchMembers(trip.id)
      .then((data) => {
        if (!current) return;
        setPeople(data);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [trip.id, version]);

  const run = async (action, doneMessage) => {
    setBusy(true);
    try {
      await action();
      if (doneMessage) toast.success(doneMessage);
      load();
      return true;
    } catch (failure) {
      toast.error(toApiError(failure).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const invite = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      toast.error(t("Enter an email address."));
      return;
    }
    const sent = await run(() => inviteMemberRequest(trip.id, { email: email.trim(), role: inviteRole }), t("Invitation sent."));
    if (sent) setEmail("");
  };

  const leave = async () => {
    setLeaving(false);
    setBusy(true);
    try {
      await leaveTripRequest(trip.id);
      toast.info(t("You left the trip."));
      navigate(DASHBOARD_PATHS.home);
    } catch (failure) {
      setBusy(false);
      toast.error(toApiError(failure).message);
    }
  };

  return (
    <Card title={t("People on this trip")} headingLevel="h2" className="trip-people">
      {failed && <p>{t("People could not be loaded.")}</p>}
      {!failed && !people && <p>{t("Checking…")}</p>}

      {people && (
        <>
          <p className="trip-people__text">
            {isOwner
              ? t("Viewers can read the trip. Editors can also change the days, notes, checklist and spending. Only you can delete the trip, share a link or manage people.")
              : t("Owner: {name}. Your role: {role}.", { name: people.owner.name, role: t(role === "editor" ? "Editor" : "Viewer") })}
          </p>

          <ul className="trip-people__list">
            {isOwner && (
              <li className="trip-people__row">
                <span className="trip-people__name">{people.owner.name}</span>
                <span className="trip-people__role">{t("Owner")}</span>
              </li>
            )}
            {people.members.map((member) => (
              <li key={member.userId || `${member.name}-${member.addedAt}`} className="trip-people__row">
                <span className="trip-people__name">
                  {member.name}
                  {member.you ? ` ${t("(you)")}` : ""}
                </span>
                {isOwner ? (
                  <>
                    <select
                      className="form-control trip-people__select"
                      aria-label={t("Role of {name}", { name: member.name })}
                      value={member.role}
                      disabled={busy}
                      onChange={(event) => run(() => setMemberRoleRequest(trip.id, member.userId, event.target.value), t("Role changed."))}
                    >
                      {ROLES.map((item) => (
                        <option key={item.value} value={item.value}>{t(item.label)}</option>
                      ))}
                    </select>
                    <Button variant="outline-danger" size="sm" leftIcon={<FiUserMinus />} disabled={busy} onClick={() => setRemoving(member)}>
                      {t("Remove")}
                    </Button>
                  </>
                ) : (
                  <span className="trip-people__role">{t(member.role === "editor" ? "Editor" : "Viewer")}</span>
                )}
              </li>
            ))}
            {people.members.length === 0 && <li className="trip-people__empty">{t("Nobody else is on this trip yet.")}</li>}
          </ul>

          {isOwner && people.invitations?.length > 0 && (
            <>
              <h3 className="trip-people__subtitle">{t("Waiting for an answer")}</h3>
              <ul className="trip-people__list">
                {people.invitations.map((item) => (
                  <li key={item.id} className="trip-people__row">
                    <span className="trip-people__name">{item.email}</span>
                    <span className="trip-people__role">{t(item.role === "editor" ? "Editor" : "Viewer")}</span>
                    <Button variant="secondary" size="sm" leftIcon={<FiX />} disabled={busy} onClick={() => run(() => cancelInviteRequest(trip.id, item.id), t("Invitation cancelled."))}>
                      {t("Cancel")}
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {isOwner && (
            <form className="trip-people__form" onSubmit={invite} noValidate>
              <div>
                <label htmlFor={emailId}>{t("Email address")}</label>
                <input id={emailId} type="email" className="form-control" value={email} maxLength={254} autoComplete="off" onChange={(event) => setEmail(event.target.value)} />
              </div>
              <div>
                <label htmlFor={roleId}>{t("Role")}</label>
                <select id={roleId} className="form-control" value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}>
                  {ROLES.map((item) => (
                    <option key={item.value} value={item.value}>{t(item.label)}</option>
                  ))}
                </select>
              </div>
              <Button type="submit" leftIcon={<FiSend />} loading={busy}>{t("Send invitation")}</Button>
              <p className="trip-people__hint">
                {t("They see the invitation after signing in with a confirmed email address. It expires after {days} days. Up to {max} people can join.", { days: people.limits.inviteDays, max: people.limits.maxMembers })}
              </p>
            </form>
          )}

          {!isOwner && (
            <Button variant="outline-danger" leftIcon={<FiLogOut />} disabled={busy} onClick={() => setLeaving(true)}>{t("Leave this trip")}</Button>
          )}
        </>
      )}

      <ConfirmDialog
        isOpen={Boolean(removing)}
        title={t("Remove this person?")}
        message={t("They will no longer see this trip. You can invite them again later.")}
        confirmLabel={t("Remove")}
        variant="warning"
        onConfirm={() => {
          const member = removing;
          setRemoving(null);
          run(() => removeMemberRequest(trip.id, member.userId), t("Person removed."));
        }}
        onCancel={() => setRemoving(null)}
      />
      <ConfirmDialog
        isOpen={leaving}
        title={t("Leave this trip?")}
        message={t("You will no longer see it. The owner can invite you again.")}
        confirmLabel={t("Leave this trip")}
        variant="warning"
        onConfirm={leave}
        onCancel={() => setLeaving(false)}
      />
    </Card>
  );
}
