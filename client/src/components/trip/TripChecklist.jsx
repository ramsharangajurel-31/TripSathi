import { useId, useState } from "react";
import { FiPlus, FiRotateCcw, FiX } from "react-icons/fi";
import { toast } from "react-toastify";

import ConfirmDialog from "../common/ConfirmDialog";
import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Button from "../ui/Button";
import Card from "../ui/Card";
import useChecklist, { CHECKLIST_GROUPS } from "../../hooks/useChecklist";
import useT from "../../hooks/useT";

/**
 * The trip's packing and to-do list: tick things off, add your own, remove
 * what you do not need, or start again from the suggestions. Changes are saved
 * as you make them. The suggestions come from the trip's month, interests and
 * travellers; they are not rules.
 */
export default function TripChecklist({ trip }) {
  const { t } = useT();
  const { items, status, error, saving, reload, toggle, add, remove, reset } = useChecklist(trip.id);
  const [text, setText] = useState("");
  const [group, setGroup] = useState(CHECKLIST_GROUPS[3]);
  const [confirmReset, setConfirmReset] = useState(false);
  const base = useId();

  const report = (result) => {
    if (result && !result.ok) toast.error(result.error);
  };

  const handleAdd = async (event) => {
    event.preventDefault();
    const result = await add(text, group);
    if (result.ok) setText("");
    else toast.error(result.error);
  };

  const handleReset = async () => {
    setConfirmReset(false);
    const result = await reset();
    if (result.ok) toast.success(t("Checklist reset to the suggestions."));
    else toast.error(result.error);
  };

  const done = items.filter((entry) => entry.done).length;
  const percent = items.length ? Math.round((done / items.length) * 100) : 0;

  return (
    <Card
      title={t("Packing and to-do list")}
      headingLevel="h2"
      className="checklist"
      actions={
        status === "ready" ? (
          <Button variant="ghost" size="sm" leftIcon={<FiRotateCcw />} onClick={() => setConfirmReset(true)}>{t("Reset")}</Button>
        ) : null
      }
    >
      {status === "loading" && <SkeletonLoader variant="block" height={160} />}

      {status === "error" && <ErrorState title={t("Could not load the checklist")} message={error.message} onRetry={reload} />}

      {status === "ready" && (
        <>
          <p className="checklist__intro">{t("Suggested for your dates and interests. Tick, add or remove anything.")}</p>

          <div className="checklist__progress">
            <div
              className="checklist__bar"
              role="progressbar"
              aria-label={t("Items done")}
              aria-valuemin={0}
              aria-valuemax={items.length}
              aria-valuenow={done}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
            <p className="checklist__count" aria-live="polite">
              {done} of {items.length} done{saving ? " · saving…" : ""}
            </p>
          </div>

          {CHECKLIST_GROUPS.map((name) => {
            const rows = items.filter((entry) => entry.group === name);
            if (rows.length === 0) return null;

            return (
              <section key={name} className="checklist__group" aria-labelledby={`${base}-${name}`}>
                <h3 id={`${base}-${name}`} className="checklist__group-title">
                  {name}
                </h3>
                <ul className="checklist__list">
                  {rows.map((entry) => (
                    <li key={entry.id} className={`checklist__item${entry.done ? " is-done" : ""}`}>
                      <label>
                        <input type="checkbox" checked={entry.done} onChange={() => toggle(entry.id).then(report)} />
                        <span>{t(entry.label)}</span>
                      </label>
                      <button
                        type="button"
                        className="checklist__remove no-print"
                        aria-label={`Remove ${t(entry.label)}`}
                        onClick={() => remove(entry.id).then(report)}
                      >
                        <FiX aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}

          {items.length === 0 && <p className="checklist__empty">{t("Nothing on the list. Add an item, or reset to get the suggestions back.")}</p>}

          <form className="checklist__add no-print" onSubmit={handleAdd}>
            <label className="sr-only" htmlFor={`${base}-new`}>{t("New item")}</label>
            <input
              id={`${base}-new`}
              className="form-control"
              type="text"
              value={text}
              maxLength={80}
              placeholder={t("Add your own item")}
              onChange={(event) => setText(event.target.value)}
            />
            <label className="sr-only" htmlFor={`${base}-group`}>{t("Group")}</label>
            <select id={`${base}-group`} className="form-control" value={group} onChange={(event) => setGroup(event.target.value)}>
              {CHECKLIST_GROUPS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <Button type="submit" leftIcon={<FiPlus />} disabled={!text.trim()}>{t("Add")}</Button>
          </form>
        </>
      )}

      <ConfirmDialog
        isOpen={confirmReset}
        title={t("Reset the checklist?")}
        message={t("Your ticks and your own items will be replaced by the suggested list.")}
        confirmLabel={t("Reset")}
        variant="warning"
        onConfirm={handleReset}
        onCancel={() => setConfirmReset(false)}
      />
    </Card>
  );
}
