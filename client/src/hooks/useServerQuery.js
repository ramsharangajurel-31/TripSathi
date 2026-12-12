import { useCallback, useEffect, useRef, useState } from "react";

import { toApiError } from "../services/api";

/**
 * Runs one read-only server request for a screen and keeps the answer.
 *
 *   const { data, loading, error, reload } =
 *     useServerQuery(key, (signal) => fetchSomething(id, signal), { delay, enabled });
 *
 *  key      text that fully describes the request. When it changes, the
 *           request runs again and an outdated one is cancelled.
 *  delay    milliseconds to wait after the last change (debounce)
 *  enabled  false = do not call the server (data stays as it was)
 *
 *  data     the latest successful answer. It is KEPT while a newer request
 *           runs, so a screen can stay filled instead of flashing empty.
 *  loading  true while the answer for the CURRENT key has not arrived
 *  error    the error of the CURRENT key (a { message, code, ... } object)
 *  reload() tries the same request again
 */
export default function useServerQuery(key, fetcher, { delay = 0, enabled = true } = {}) {
  const [state, setState] = useState({ dataKey: null, data: null, errorKey: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const fetcherRef = useRef(fetcher);

  // The newest fetcher is used without restarting the request on every render.
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    if (!enabled) return undefined;

    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      fetcherRef
        .current(controller.signal)
        .then((data) =>
          setState((previous) => ({ ...previous, dataKey: key, data, errorKey: null, error: null }))
        )
        .catch((failure) => {
          if (controller.signal.aborted) return;
          setState((previous) => ({ ...previous, errorKey: key, error: toApiError(failure) }));
        });
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, delay, enabled, attempt]);

  const reload = useCallback(() => {
    setState((previous) => ({ ...previous, errorKey: null, error: null }));
    setAttempt((count) => count + 1);
  }, []);

  return {
    data: state.data,
    loading: enabled && state.dataKey !== key && state.errorKey !== key,
    error: state.errorKey === key ? state.error : null,
    reload,
  };
}