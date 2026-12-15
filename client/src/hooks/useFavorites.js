import { useCallback } from "react";

import useAuth from "./useAuth";
import useResource from "./useResource";
import { toApiError } from "../services/api";
import { addFavoriteRequest, fetchFavorites, removeFavoriteRequest } from "../services/favoritesApi";
import { createResource } from "../services/resource";
import { registerUserResource } from "../services/userData";

// One shared list for the whole app, forgotten whenever the signed-in user changes.
const favoritesResource = registerUserResource(createResource(fetchFavorites, []));

// A resource that is never loaded, so signed-out visitors cause no request.
const NOTHING = createResource(async () => [], []);
const NO_SLUGS = [];

/**
 * The signed-in user's favourite destinations.
 *
 *   const { slugs, isFavorite, toggle, loading, error, reload } = useFavorites();
 *
 *  slugs         destination slugs, in the order they were added ([] when signed out)
 *  isFavorite(slug)
 *  toggle(slug)  adds or removes; resolves to { ok: true, saved } or { ok: false, error }.
 *                The heart changes at once and goes back if the server refuses.
 */
export default function useFavorites() {
  const { isAuthenticated } = useAuth();
  const { data, loading, error, reload } = useResource(isAuthenticated ? favoritesResource : NOTHING);
  const slugs = isAuthenticated ? data : NO_SLUGS;

  const toggle = useCallback(async (slug) => {
    const wasSaved = favoritesResource.getSnapshot().data.includes(slug);
    const apply = (list, saved) => (saved ? [...list.filter((item) => item !== slug), slug] : list.filter((item) => item !== slug));

    favoritesResource.update((list) => apply(list, !wasSaved));

    try {
      const saved = await (wasSaved ? removeFavoriteRequest(slug) : addFavoriteRequest(slug));
      favoritesResource.update(() => saved);
      return { ok: true, saved: !wasSaved };
    } catch (failure) {
      favoritesResource.update((list) => apply(list, wasSaved));
      return { ok: false, error: toApiError(failure).message };
    }
  }, []);

  const isFavorite = useCallback((slug) => slugs.includes(slug), [slugs]);

  return { slugs, isFavorite, toggle, loading: isAuthenticated && loading, error: isAuthenticated ? error : null, reload };
}
