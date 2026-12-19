import { useCallback, useEffect, useRef, useState } from "react";

import { toApiError } from "../services/api";
import { fetchReadiness, saveReadinessRequest } from "../services/planningApi";

/**
 * A trip's readiness check.
 *
 *   const { readiness, status, error, saving, reload, setConfirmed } = useReadiness(tripId);
 *
 *  status  "loading" | "ready" | "error"
 *  setConfirmed(keys)  saves the self-declared items; resolves { ok } or { ok:false, error }
 */
export default function useReadiness(tripId) {
  const [state, setState] = useState({ status: "loading", readiness: null, error: null });
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchReadiness(tripId, controller.signal)
      .then((readiness) => alive.current && setState({ status: "ready", readiness, error: null }))
      .catch((failure) => {
        if (controller.signal.aborted || !alive.current) return;
        setState((previous) => (previous.readiness ? previous : { status: "error", readiness: null, error: toApiError(failure) }));
      });
    return () => controller.abort();
  }, [tripId, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  const setConfirmed = useCallback(
    async (keys) => {
      setSaving(true);
      try {
        const readiness = await saveReadinessRequest(tripId, keys);
        if (alive.current) setState({ status: "ready", readiness, error: null });
        return { ok: true };
      } catch (failure) {
        return { ok: false, error: toApiError(failure).message };
      } finally {
        if (alive.current) setSaving(false);
      }
    },
    [tripId]
  );

  return { ...state, saving, reload, setConfirmed };
}
