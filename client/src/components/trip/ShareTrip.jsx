import { useEffect, useId, useState } from "react";
import { FiCopy, FiLink, FiLock } from "react-icons/fi";
import { toast } from "react-toastify";

import ConfirmDialog from "../common/ConfirmDialog";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { toApiError } from "../../services/api";
import { fetchShare, shareUrl, startShareRequest, stopShareRequest } from "../../services/shareApi";

/**
 * "Share this trip": makes a read-only link to the itinerary, its costs and
 * its route. Your notes and checklist are not shared. Stopping the sharing
 * ends the link at once.
 */
export default function ShareTrip({ trip }) {
  const [share, setShare] = useState(null); // { shared, token } once loaded
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [failed, setFailed] = useState(false);
  const fieldId = useId();

  useEffect(() => {
    let current = true;
    fetchShare(trip.id)
      .then((data) => current && setShare(data))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [trip.id]);

  const run = async (action, doneMessage) => {
    setBusy(true);
    try {
      setShare(await action(trip.id));
      if (doneMessage) toast.success(doneMessage);
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  const url = share?.shared ? shareUrl(share.token) : "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      // No clipboard permission: select the text so the person can copy it.
      document.getElementById(fieldId)?.select();
      toast.info("Press Ctrl+C to copy the link.");
    }
  };

  return (
    <Card title="Share this trip" headingLevel="h2" className="share-trip">
      {failed && <p>Sharing is not available right now. Try again later.</p>}

      {!failed && !share && <p className="share-trip__text">Checking…</p>}

      {share && !share.shared && (
        <>
          <p className="share-trip__text">
            Make a link that shows this itinerary, its costs and its route to anyone you send it to. They do not need
            an account. Your notes and checklist stay private.
          </p>
          <Button leftIcon={<FiLink />} loading={busy} onClick={() => run(startShareRequest, "Link created.")}>
            Create share link
          </Button>
        </>
      )}

      {share?.shared && (
        <>
          <p className="share-trip__text">Anyone with this link can view this trip. They cannot change it.</p>
          <div className="share-trip__row">
            <label className="sr-only" htmlFor={fieldId}>
              Share link
            </label>
            <input id={fieldId} className="form-control" readOnly value={url} onFocus={(event) => event.target.select()} />
            <Button leftIcon={<FiCopy />} onClick={handleCopy}>
              Copy link
            </Button>
            <Button variant="outline-danger" leftIcon={<FiLock />} disabled={busy} onClick={() => setConfirmStop(true)}>
              Stop sharing
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={confirmStop}
        title="Stop sharing this trip?"
        message="The link will stop working at once. If you share again later, you get a new link."
        confirmLabel="Stop sharing"
        variant="warning"
        onConfirm={() => {
          setConfirmStop(false);
          run(stopShareRequest, "Sharing stopped.");
        }}
        onCancel={() => setConfirmStop(false)}
      />
    </Card>
  );
}
