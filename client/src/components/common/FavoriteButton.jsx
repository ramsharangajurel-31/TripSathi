import { Link, useLocation } from "react-router-dom";
import { FiHeart } from "react-icons/fi";
import { toast } from "react-toastify";

import useAuth from "../../hooks/useAuth";
import useFavorites from "../../hooks/useFavorites";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

/**
 * A heart that saves a destination to the signed-in user's favourites.
 * Signed-out visitors get a link to the login page (and come back here after).
 * Keep it OUTSIDE other links: a button inside a link is not valid HTML.
 *
 * Props
 *  slug   the destination's id (its slug)
 *  name   the destination's name, for the screen-reader label
 *  className  extra class
 */
export default function FavoriteButton({ slug, name, className }) {
  const { t } = useT();
  const { isAuthenticated } = useAuth();
  const { isFavorite, toggle } = useFavorites();
  const location = useLocation();

  if (!isAuthenticated) {
    return (
      <Link
        to="/login"
        state={{ from: location }}
        className={classNames("favorite-btn", className)}
        aria-label={`Sign in to save ${name} to your favourites`}
        title={t("Sign in to save")}
      >
        <FiHeart aria-hidden="true" />
      </Link>
    );
  }

  const saved = isFavorite(slug);

  const handleClick = async () => {
    const result = await toggle(slug);
    if (!result.ok) toast.error(result.error);
  };

  return (
    <button
      type="button"
      className={classNames("favorite-btn", saved && "is-saved", className)}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from your favourites` : `Save ${name} to your favourites`}
      title={saved ? "Remove from favourites" : "Save to favourites"}
      onClick={handleClick}
    >
      <FiHeart aria-hidden="true" />
    </button>
  );
}
