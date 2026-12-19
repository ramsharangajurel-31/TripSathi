import { useCallback, useEffect, useId, useState } from "react";
import { FiSend, FiTrash2 } from "react-icons/fi";
import { toast } from "react-toastify";

import Button from "../ui/Button";
import Card from "../ui/Card";
import { toApiError } from "../../services/api";
import { addCommentRequest, deleteCommentRequest, fetchComments } from "../../services/collaborationApi";
import { formatDate } from "../../utils/formatDate";
import useT from "../../hooks/useT";

const MAX = 500; // same as the server

/** Short comments from everyone on the trip. You can delete your own; the owner can delete any. */
export default function TripComments({ trip }) {
  const { t } = useT();
  const fieldId = useId();
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let current = true;
    fetchComments(trip.id)
      .then((data) => {
        if (!current) return;
        setItems(data);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [trip.id, version]);

  const post = async (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await addCommentRequest(trip.id, text.trim());
      setText("");
      load();
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    try {
      await deleteCommentRequest(trip.id, id);
      toast.success(t("Comment deleted."));
      load();
    } catch (failure) {
      toast.error(toApiError(failure).message);
    }
  };

  return (
    <Card title={t("Comments")} headingLevel="h2" className="trip-comments">
      {failed && <p>{t("Comments could not be loaded.")}</p>}
      {!failed && !items && <p>{t("Checking…")}</p>}

      {items && (
        <>
          {items.length === 0 ? (
            <p className="trip-comments__empty">{t("No comments yet.")}</p>
          ) : (
            <ul className="trip-comments__list">
              {items.map((item) => (
                <li key={item.id} className="trip-comments__item">
                  <p className="trip-comments__meta">
                    <strong>{item.authorName}</strong> · {formatDate(item.createdAt)}
                  </p>
                  <p className="trip-comments__text">{item.text}</p>
                  {item.canDelete && (
                    <button type="button" className="trip-comments__delete" onClick={() => remove(item.id)} aria-label={t("Delete this comment")}>
                      <FiTrash2 aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form className="trip-comments__form" onSubmit={post} noValidate>
            <label htmlFor={fieldId}>{t("Write a comment")}</label>
            <textarea id={fieldId} className="form-control" rows={3} maxLength={MAX} value={text} onChange={(event) => setText(event.target.value)} />
            <p className="trip-comments__count">{t("{count} of {max}", { count: text.length, max: MAX })}</p>
            <Button type="submit" leftIcon={<FiSend />} loading={busy} disabled={!text.trim()}>{t("Post")}</Button>
          </form>
        </>
      )}
    </Card>
  );
}
