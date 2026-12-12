import { useCallback } from "react";

import useResource from "./useResource";
import { fetchActivities, fetchDestinations } from "../services/catalogApi";
import { createResource } from "../services/resource";

const destinationsResource = createResource(fetchDestinations);
const activitiesResource = createResource(fetchActivities);

/**
 * Active destinations from the server.
 *   const { destinations, loading, error, reload, getById } = useDestinations();
 * getById(slug) returns the destination or null.
 */
export default function useDestinations() {
  const { data, loading, error, reload } = useResource(destinationsResource);

  const getById = useCallback(
    (id) => data.find((destination) => destination.id === id) || null,
    [data]
  );

  return { destinations: data, loading, error, reload, getById };
}

/** Active activities from the server: { activities, loading, error, reload }. */
export function useActivities() {
  const { data, loading, error, reload } = useResource(activitiesResource);
  return { activities: data, loading, error, reload };
}