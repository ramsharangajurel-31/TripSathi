import { useCallback, useMemo } from "react";

import useResource from "./useResource";
import {
  deleteTripRequest,
  fetchTrips,
  setSavedRequest,
} from "../services/tripsApi";
import { createResource } from "../services/resource";
import { registerUserResource } from "../services/userData";

// One shared list for the whole app (dashboard, saved trips, compare). It is
// forgotten whenever the signed-in user changes.
const tripsResource = registerUserResource(createResource(fetchTrips));

/** Fetches the list again in the background (after a trip is created, say). */
export const refreshTrips = () => tripsResource.load(true);

/**
 * The signed-in user's trips, newest first, loaded from the server.
 *
 *   const { trips, savedTrips, loading, error, reload,
 *           toggleSaved, deleteTrip } = useTrips();
 *
 * `trips` are SUMMARIES: no daily itinerary, but with the server's own
 * `costs`, `status`, `durationDays` and `activityCount`. Open one with
 * useTrip(id) to get the full plan.
 *
 * toggleSaved(id) and deleteTrip(id) return a promise and throw when the
 * server refuses, so the caller can show the message.
 */
export default function useTrips() {
  const { data, loading, error, reload } = useResource(tripsResource);

  const savedTrips = useMemo(() => data.filter((trip) => trip.saved), [data]);

  const toggleSaved = useCallback(
    async (tripId) => {
      const current = data.find((trip) => trip.id === tripId);
      const updated = await setSavedRequest(tripId, !current?.saved);

      tripsResource.update((list) =>
        list.map((trip) => (trip.id === tripId ? { ...trip, saved: updated.saved } : trip))
      );
      return updated;
    },
    [data]
  );

  const deleteTrip = useCallback(async (tripId) => {
    await deleteTripRequest(tripId);
    tripsResource.update((list) => list.filter((trip) => trip.id !== tripId));
  }, []);

  return { trips: data, savedTrips, loading, error, reload, toggleSaved, deleteTrip };
}