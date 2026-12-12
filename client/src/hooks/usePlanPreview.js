import { useEffect, useState } from "react";

import { toApiError } from "../services/api";
import { previewTripRequest } from "../services/tripsApi";
import { toTripBody } from "../utils/tripPayload";

/**
 * The review step's estimate: the SERVER plans the trip without saving it,
 * so the numbers shown are the numbers the saved trip will have.
 * Waits a moment after the last change, and cancels an outdated request.
 *
 * Returns { plan, loading, error }
 */
export default function usePlanPreview(values) {
  const body = JSON.stringify(toTripBody(values));
  const [result, setResult] = useState({ body: null, plan: null, error: "" });

  useEffect(() => {
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      previewTripRequest(JSON.parse(body), controller.signal)
        .then((plan) => setResult({ body, plan, error: "" }))
        .catch((error) => {
          if (controller.signal.aborted) return;
          setResult({ body, plan: null, error: toApiError(error).message });
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [body]);

  const current = result.body === body;
  return {
    plan: current ? result.plan : null,
    error: current ? result.error : "",
    loading: !current,
  };
}