import { useCallback, useEffect, useRef } from "react";

import useAuth from "./useAuth";
import useResource from "./useResource";
import { toApiError } from "../services/api";
import { fetchRecommendations, hideSuggestionRequest, showAllSuggestionsRequest } from "../services/recommendationsApi";
import { createResource } from "../services/resource";
import { registerUserResource } from "../services/userData";

const EMPTY = { items: [], hidden: [], personalized: false };
const recommendationsResource = registerUserResource(createResource(fetchRecommendations, EMPTY));

// A resource that is never loaded, so signed-out visitors cause no request.
const NOTHING = createResource(async () => EMPTY, EMPTY);

/**
 * Suggested destinations from the server, with the reasons for each.
 *
 *   const { items, hidden, personalized, error, hide, showAll } = useRecommendations();
 *
 *  items     [{ slug, reasons: [{ type, interests? }] }]
 *  hidden    slugs the user chose to hide
 *  hide(slug) / showAll()   resolve to { ok: true } or { ok: false, error }
 *
 * The list is read again when the saved preferences change.
 */
export default function useRecommendations() {
  const { isAuthenticated, user } = useAuth();
  const { data, loading, error, reload } = useResource(isAuthenticated ? recommendationsResource : NOTHING);

  const preferencesKey = JSON.stringify(user?.travelPreferences ?? null);
  const firstKey = useRef(preferencesKey);
  useEffect(() => {
    if (!isAuthenticated || firstKey.current === preferencesKey) return;
    firstKey.current = preferencesKey;
    reload();
  }, [isAuthenticated, preferencesKey, reload]);

  const act = useCallback(
    async (request) => {
      try {
        await request();
        reload();
        return { ok: true };
      } catch (failure) {
        return { ok: false, error: toApiError(failure).message };
      }
    },
    [reload]
  );

  const hide = useCallback((slug) => act(() => hideSuggestionRequest(slug)), [act]);
  const showAll = useCallback(() => act(showAllSuggestionsRequest), [act]);

  return { ...(isAuthenticated ? data : EMPTY), loading: isAuthenticated && loading, error: isAuthenticated ? error : null, hide, showAll };
}
