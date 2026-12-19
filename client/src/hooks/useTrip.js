import { useCallback, useEffect, useRef, useState } from "react";

import { refreshTrips } from "./useTrips";
import { toApiError } from "../services/api";
import { deleteTripRequest, fetchTrip, setSavedRequest, updateTripRequest } from "../services/tripsApi";
import { buildEditBody } from "../utils/tripPayload";

/**
 * One trip, with its full day-by-day plan, loaded from the server.
 *
 *   const { trip, status, error, reload, applyChange, toggleSaved, remove } = useTrip(tripId);
 *
 *  status   "loading" | "ready" | "error"   (a reload keeps showing the trip)
 *  error    { message, code, ... } when status is "error" (code TRIP_NOT_FOUND
 *           for a trip that is deleted or belongs to someone else)
 *  reload() fetches the trip again
 *
 *  applyChange(updater)
 *      updater(trip) returns the edited copy of the trip (see utils/tripEditUtils.js).
 *      Only what changed is sent, with the version the edit was based on, and the
 *      page shows what the server confirmed. Resolves to
 *        { ok: true }                       saved (or nothing had changed)
 *        { ok: false, conflict: true }      the trip was changed somewhere else;
 *                                           the latest version is loaded
 *        { ok: false, error }               the server refused; error is a message
 *
 *  toggleSaved()  resolves to the updated trip; throws when the server refuses
 *  remove()       deletes the trip; throws when the server refuses
 */
export default function useTrip(tripId) {
  const [state, setState] = useState({ status: "loading", trip: null, error: null });
  const latest = useRef(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const trip = await fetchTrip(tripId);
      latest.current = trip;
      if (alive.current) setState({ status: "ready", trip, error: null });
    } catch (failure) {
      if (!alive.current) return;
      // A failed reload of a trip we already have keeps showing it.
      setState((previous) =>
        previous.trip ? previous : { status: "error", trip: null, error: toApiError(failure) }
      );
    }
  }, [tripId]);

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => load(), [load]);

  const applyChange = useCallback(
    async (updater) => {
      const before = latest.current;
      if (!before) return { ok: false, error: "The trip is not loaded yet." };

      const body = buildEditBody(before, updater(before));
      if (!body) return { ok: true };

      try {
        const updated = await updateTripRequest(tripId, body);
        latest.current = updated;
        if (alive.current) setState({ status: "ready", trip: updated, error: null });
        refreshTrips();
        return { ok: true };
      } catch (failure) {
        const info = toApiError(failure);
        if (info.code === "VERSION_CONFLICT") {
          await load();
          return { ok: false, conflict: true };
        }
        return { ok: false, error: info.message };
      }
    },
    [tripId, load]
  );

  const toggleSaved = useCallback(async () => {
    const current = latest.current;
    const updated = await setSavedRequest(tripId, !current?.saved);
    const next = { ...current, saved: updated.saved };
    latest.current = next;
    if (alive.current) setState({ status: "ready", trip: next, error: null });
    refreshTrips();
    return updated;
  }, [tripId]);

  const remove = useCallback(async () => {
    await deleteTripRequest(tripId);
    refreshTrips();
  }, [tripId]);

  return { ...state, reload, applyChange, toggleSaved, remove };
}
