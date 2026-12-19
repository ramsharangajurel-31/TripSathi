import { useCallback, useEffect, useState } from "react";
import { FiCheck, FiX } from "react-icons/fi";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";

import Button from "../ui/Button";
import Card from "../ui/Card";
import { tripPath } from "../../data/dashboardData";
import { toApiError } from "../../services/api";
import {
  acceptInvitationRequest,
  declineInvitationRequest,
  fetchMyInvitations,
  fetchSharedTrips,
} from "../../services/collaborationApi";
import { formatDateRange } from "../../utils/formatDate";
import useT from "../../hooks/useT";

const roleLabel = (role) => (role === "editor" ? "Editor" : "Viewer");

/**
 * "Shared trips": invitations waiting for an answer, and trips other people
 * shared with you. Shows nothing when there is neither.
 */
export default function SharedTrips() {
  const { t } = useT();
  const [invitations, setInvitations] = useState({ items: [], needsVerification: false });
  const [trips, setTrips] = useState([]);
  const [busy, setBusy] = useState(false);

  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let current = true;
    Promise.all([fetchMyInvitations(), fetchSharedTrips()])
      .then(([invites, shared]) => {
        if (!current) return;
        setInvitations(invites);
        setTrips(shared);
      })
      .catch(() => {
        // This card is an extra: if it cannot load, the dashboard simply does not show it.
      });
    return () => {
      current = false;
    };
  }, [version]);

  const answer = async (request, id, doneMessage) => {
    setBusy(true);
    try {
      await request(id);
      toast.success(doneMessage);
      load();
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  if (invitations.items.length === 0 && trips.length === 0 && !invitations.needsVerification) return null;

  return (
    <Card title={t("Shared trips")} headingLevel="h2" className="shared-trips">
      {invitations.needsVerification && (
        <p className="shared-trips__note">{t("If someone invited you to a trip, confirm your email address to see the invitation.")}</p>
      )}

      {invitations.items.length > 0 && (
        <ul className="shared-trips__list">
          {invitations.items.map((invite) => (
            <li key={invite.id} className="shared-trips__row">
              <span className="shared-trips__text">
                {t("{name} invited you to {title} as {role}.", { name: invite.inviterName, title: invite.tripTitle, role: t(roleLabel(invite.role)) })}
              </span>
              <Button size="sm" leftIcon={<FiCheck />} disabled={busy} onClick={() => answer(acceptInvitationRequest, invite.id, t("You joined the trip."))}>{t("Accept")}</Button>
              <Button size="sm" variant="secondary" leftIcon={<FiX />} disabled={busy} onClick={() => answer(declineInvitationRequest, invite.id, t("Invitation declined."))}>{t("Decline")}</Button>
            </li>
          ))}
        </ul>
      )}

      {trips.length > 0 && (
        <ul className="shared-trips__list">
          {trips.map((trip) => (
            <li key={trip.id} className="shared-trips__row">
              <Link to={tripPath(trip.id)} className="shared-trips__link">
                <strong>{trip.title}</strong>
                <span className="shared-trips__meta">
                  {t("By {name}", { name: trip.ownerName })} · {t(roleLabel(trip.role))} · {formatDateRange(trip.departureDate, trip.returnDate)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
