import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import Modal from "../common/Modal";
import Button from "../ui/Button";
import Input from "../ui/Input";
import { tripPath } from "../../data/dashboardData";
import { refreshTrips } from "../../hooks/useTrips";
import { toApiError } from "../../services/api";
import { copySharedTripRequest } from "../../services/shareApi";
import { addDays, formatDateRange, todayISO } from "../../utils/formatDate";
import { getDurationDays } from "../../utils/tripUtils";
import useT from "../../hooks/useT";

/**
 * "Copy this trip": a signed-in visitor picks a departure date and gets their
 * own editable copy of a shared trip. Mounted only while open.
 */
export default function CopySharedTripModal({ token, trip, onClose }) {
  const { t } = useT();
  const navigate = useNavigate();
  const length = getDurationDays(trip.departureDate, trip.returnDate);
  const [departureDate, setDepartureDate] = useState(() => addDays(todayISO(), 30));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!departureDate) return setError("Choose a departure date.");
    if (departureDate < todayISO()) return setError("Choose today or a later date.");

    setBusy(true);
    setError("");
    try {
      const copy = await copySharedTripRequest(token, { departureDate });
      refreshTrips();
      toast.success(t("The trip is now in your account."));
      navigate(tripPath(copy.id));
    } catch (failure) {
      setError(toApiError(failure).message);
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={busy ? () => {} : onClose}
      title={t("Copy this trip to your account")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>{t("Cancel")}</Button>
          <Button type="submit" form="copy-shared-form" loading={busy}>{t("Copy trip")}</Button>
        </>
      }
    >
      <form id="copy-shared-form" onSubmit={handleSubmit} noValidate>
        <p>
          You get your own copy of this plan, {length} {length === 1 ? "day" : "days"} long, that you can edit, save and
          track. The person who shared it keeps theirs.
        </p>
        <Input
          label={t("Your departure date")}
          type="date"
          name="departureDate"
          min={todayISO()}
          value={departureDate}
          onChange={(event) => setDepartureDate(event.target.value)}
          error={error}
          hint={departureDate ? `The trip would run ${formatDateRange(departureDate, addDays(departureDate, length - 1))}.` : undefined}
        />
      </form>
    </Modal>
  );
}
