import { useCallback, useMemo } from "react";

import useResource from "./useResource";
import useT from "./useT";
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
  const { data: english, loading, error, reload } = useResource(destinationsResource);
  const { lang } = useT();

  // In Nepali, a destination shows its Nepali name when the catalog has one. The id never changes.
  const data = useMemo(
    () =>
      lang === "ne"
        ? english.map((destination) => (destination.nameNe ? { ...destination, name: destination.nameNe, nameEn: destination.name } : destination))
        : english,
    [english, lang]
  );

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