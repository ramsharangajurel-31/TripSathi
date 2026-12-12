import { useCallback } from "react";

import useServerQuery from "./useServerQuery";
import {
  createActivityRequest,
  createAttractionRequest,
  createDestinationRequest,
  deleteActivityRequest,
  deleteAttractionRequest,
  deleteDestinationRequest,
  describeError,
  fetchAdminActivities,
  fetchAdminAttractions,
  fetchAdminDestinations,
  setActivityStatusRequest,
  setAttractionStatusRequest,
  setDestinationStatusRequest,
  updateActivityRequest,
  updateAttractionRequest,
  updateDestinationRequest,
} from "../services/adminApi";

const NONE = [];

// Every action returns { ok: true, result } or { ok: false, error }, and
// reads the list again after a success, so the table shows what the server holds.
function useCollection(key, fetcher, requests) {
  const { data, loading, error, reload } = useServerQuery(key, (signal) => fetcher(signal));

  const run = useCallback(
    (request) =>
      async (...args) => {
        try {
          const result = await request(...args);
          reload();
          return { ok: true, result };
        } catch (failure) {
          return { ok: false, error: describeError(failure) };
        }
      },
    [reload]
  );

  return {
    items: data ?? NONE,
    loading,
    error,
    reload,
    create: run(requests.create),
    update: run(requests.update),
    setStatus: run(requests.setStatus),
    remove: run(requests.remove),
  };
}

/**
 * The destinations as an administrator sees them: hidden ones too, each with
 * `status` and `counts` { attractions, activities }.
 *   create(data), update(id, data, existing), setStatus(id, status), remove(id)
 * `remove` also deletes the destination's attractions and activities.
 */
export const useAdminDestinations = () =>
  useCollection("admin-destinations", fetchAdminDestinations, {
    create: createDestinationRequest,
    update: updateDestinationRequest,
    setStatus: setDestinationStatusRequest,
    remove: deleteDestinationRequest,
  });

/** Every attraction, hidden ones too. create(data), update(id, data), setStatus, remove. */
export const useAdminAttractions = () =>
  useCollection("admin-attractions", fetchAdminAttractions, {
    create: createAttractionRequest,
    update: updateAttractionRequest,
    setStatus: setAttractionStatusRequest,
    remove: deleteAttractionRequest,
  });

/** Every activity, hidden ones too. create(data), update(id, data), setStatus, remove. */
export const useAdminActivities = () =>
  useCollection("admin-activities", fetchAdminActivities, {
    create: createActivityRequest,
    update: updateActivityRequest,
    setStatus: setActivityStatusRequest,
    remove: deleteActivityRequest,
  });
