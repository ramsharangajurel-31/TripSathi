import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import Modal from "../common/Modal";
import Button from "../ui/Button";
import Input from "../ui/Input";
import { tripPath } from "../../data/dashboardData";
import { refreshTrips } from "../../hooks/useTrips";
import { toApiError } from "../../services/api";
import { duplicateTripRequest } from "../../services/tripsApi";
import { addDays, formatDateRange, todayISO } from "../../utils/formatDate";
import { getDurationDays } from "../../utils/tripUtils";

/**
 * "Plan again": asks for a new departure date and makes a copy of the trip on
 * those dates. The original is not changed. Mounted only while open.
 */
export default function PlanAgainModal({ trip, onClose }) {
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
      const copy = await duplicateTripRequest(trip.id, { departureDate });
      refreshTrips();
      toast.success("New trip created.");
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
      title="Plan this trip again"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="plan-again-form" loading={busy}>
            Create copy
          </Button>
        </>
      }
    >
      <form id="plan-again-form" onSubmit={handleSubmit} noValidate>
        <p>
          Makes a new trip with the same plan, {length} {length === 1 ? "day" : "days"} long. Your original stays as it is.
        </p>
        <Input
          label="New departure date"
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
