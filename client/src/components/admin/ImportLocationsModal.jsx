import { useState } from "react";
import { toast } from "react-toastify";

import Modal from "../common/Modal";
import Button from "../ui/Button";
import { describeError } from "../../services/adminApi";
import { planLocationImport } from "../../utils/locationImport";

/**
 * Fills in map locations from a CSV file (the one the table's "Export CSV"
 * makes, with Latitude and Longitude filled in). Shows what would change before
 * anything is saved. By default records that already have a location are kept.
 *
 * Props
 *  kind      "destinations" | "attractions"
 *  rows      the records in the table now
 *  save      async (row, location) => saves one location (throws on failure)
 *  onDone    called after saving, to reload the table
 *  onClose
 */
export default function ImportLocationsModal({ kind, rows, save, onDone, onClose }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [progress, setProgress] = useState(null); // { done, total }
  const [failed, setFailed] = useState([]);

  const plan = text ? planLocationImport(text, rows, { kind, onlyMissing }) : null;
  const busy = progress !== null;

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFailed([]);
    setText(await file.text());
  };

  const apply = async () => {
    const queue = [...plan.updates];
    const problems = [];
    let done = 0;
    setProgress({ done: 0, total: queue.length });

    // A few at a time, so a long list is quick but the server is not flooded.
    const worker = async () => {
      while (queue.length > 0) {
        const { row, location } = queue.shift();
        try {
          await save(row, location);
        } catch (failure) {
          problems.push(`${row.name}: ${describeError(failure)}`);
        }
        done += 1;
        setProgress({ done, total: plan.updates.length });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);

    setProgress(null);
    onDone();
    const saved = plan.updates.length - problems.length;
    if (saved > 0) toast.success(`${saved} ${saved === 1 ? "location" : "locations"} saved.`);
    if (problems.length > 0) setFailed(problems);
    else onClose();
  };

  return (
    <Modal
      isOpen
      onClose={busy ? () => {} : onClose}
      title={`Import ${kind === "attractions" ? "attraction" : "destination"} locations`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Close
          </Button>
          <Button onClick={apply} loading={busy} disabled={!plan || plan.updates.length === 0}>
            {plan && plan.updates.length > 0 ? `Save ${plan.updates.length} locations` : "Save locations"}
          </Button>
        </>
      }
    >
      <p>
        Use <strong>Export CSV</strong> on this page, fill in the <strong>Latitude</strong> and <strong>Longitude</strong>{" "}
        columns (decimal degrees, for example 27.7172 and 85.3240), and choose the file here. Nothing is saved until you
        confirm.
      </p>

      <input className="import-modal__file" type="file" accept=".csv,text/csv" onChange={handleFile} disabled={busy} aria-label="CSV file" />
      {fileName && <p className="text-sm">File: {fileName}</p>}

      <label className="check-row">
        <input type="checkbox" checked={onlyMissing} onChange={(event) => setOnlyMissing(event.target.checked)} disabled={busy} /> Keep
        locations that are already set (only fill the missing ones)
      </label>

      {plan?.error && (
        <div className="alert alert--danger" role="alert">
          {plan.error}
        </div>
      )}

      {plan && !plan.error && (
        <div role="status">
          <p>
            <strong>{plan.updates.length}</strong> to save, <strong>{plan.skipped.length}</strong> skipped, {plan.blank} without
            coordinates.
          </p>
          {plan.skipped.length > 0 && (
            <ul className="import-modal__list">
              {plan.skipped.slice(0, 50).map((item) => (
                <li key={`${item.line}-${item.reason}`}>
                  Line {item.line}
                  {item.text ? ` (${item.text})` : ""}: {item.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {busy && <p role="status">Saving {progress.done} of {progress.total}...</p>}

      {failed.length > 0 && (
        <div className="alert alert--danger" role="alert">
          <p>{failed.length} could not be saved:</p>
          <ul className="import-modal__list">
            {failed.slice(0, 20).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
