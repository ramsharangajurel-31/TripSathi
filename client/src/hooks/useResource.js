import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * Subscribes a component to a shared resource (see services/resource.js)
 * and starts the first load. Returns { data, loading, error, reload }.
 * A failed load is not retried by itself: the page shows the error and a
 * retry button that calls reload().
 */
export default function useResource(resource) {
  const snapshot = useSyncExternalStore(resource.subscribe, resource.getSnapshot);

  useEffect(() => {
    if (snapshot.status === "idle") resource.load();
  }, [snapshot.status, resource]);

  const reload = useCallback(() => resource.load(true), [resource]);

  return {
    data: snapshot.data,
    loading: snapshot.status === "idle" || snapshot.status === "loading",
    error: snapshot.status === "error" ? snapshot.error : null,
    reload,
  };
}