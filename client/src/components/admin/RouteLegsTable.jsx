import { useState } from "react";
import { toast } from "react-toastify";
import { FiCheckCircle, FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";

import ConfirmDialog from "../common/ConfirmDialog";
import Modal from "../common/Modal";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Select from "../ui/Select";
import DataTable from "./DataTable";
import {
  createRouteLegRequest,
  deleteRouteLegRequest,
  describeError,
  updateRouteLegRequest,
} from "../../services/adminApi";
import { formatCurrency } from "../../utils/formatCurrency";

const MODES = [
  { value: "road", label: "Road" },
  { value: "flight", label: "Flight" },
];
const CONFIDENCE = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
const METHOD_TEXT = { "seed-estimate": "Sample estimate", osrm: "Computed from map data", manual: "Entered by hand" };

const blank = { from: "", to: "", mode: "road", distanceKm: "", hours: "", fare: "", confidence: "low", verified: false, sourceName: "", sourceUrl: "" };

const toForm = (leg) => ({
  from: leg.from,
  to: leg.to,
  mode: leg.mode,
  distanceKm: String(leg.distanceKm ?? ""),
  hours: leg.hours === undefined || leg.hours === null ? "" : String(leg.hours),
  fare: leg.fare === undefined || leg.fare === null ? "" : String(leg.fare),
  confidence: leg.confidence,
  verified: leg.verificationStatus === "verified",
  sourceName: leg.dataSource?.name || "",
  sourceUrl: leg.dataSource?.url || "",
});

const number = (text) => (text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null);

function LegModal({ leg, onClose, onSaved }) {
  const isNew = !leg;
  const [form, setForm] = useState(() => (leg ? toForm(leg) : blank));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const flight = form.mode === "flight";

  const save = async () => {
    const distanceKm = number(form.distanceKm);
    if (distanceKm === null || distanceKm < 0) return setError("Enter the distance in kilometres (0 for a flight with no road).");

    const body = { distanceKm, confidence: form.confidence };
    if (flight) {
      const fare = number(form.fare);
      const hours = number(form.hours);
      if (fare === null || hours === null) return setError("A flight needs a fare in rupees and the total hours.");
      body.fare = fare;
      body.hours = hours;
    }

    if (form.verified) {
      body.verificationStatus = "verified";
      body.dataSource = { name: form.sourceName.trim(), ...(form.sourceUrl.trim() && { url: form.sourceUrl.trim() }) };
    } else if (!isNew) {
      body.verificationStatus = "estimated";
    }

    setSaving(true);
    setError("");
    try {
      const saved = isNew
        ? await createRouteLegRequest({ from: form.from.trim().toLowerCase(), to: form.to.trim().toLowerCase(), mode: form.mode, ...body })
        : await updateRouteLegRequest(leg.id, body);
      toast.success("Route leg saved.");
      onSaved(saved, isNew);
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isNew ? "Add a route leg" : `${leg.from} - ${leg.to} (${leg.mode})`}
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      {isNew && (
        <>
          <Input label="From (destination slug)" required hint="For example: pokhara" value={form.from} onChange={set("from")} />
          <Input label="To (destination slug)" required hint="For example: chitwan" value={form.to} onChange={set("to")} />
          <Select label="Mode" options={MODES} value={form.mode} onChange={set("mode")} />
        </>
      )}

      <Input label="Road distance (km)" inputMode="decimal" value={form.distanceKm} onChange={set("distanceKm")} />
      {flight && (
        <>
          <Input label="One-way fare (NPR per person)" inputMode="numeric" value={form.fare} onChange={set("fare")} />
          <Input label="Total hours, including any road transfer" inputMode="decimal" value={form.hours} onChange={set("hours")} />
        </>
      )}
      <Select label="How sure are we?" options={CONFIDENCE} value={form.confidence} onChange={set("confidence")} />

      <label className="check">
        <input
          type="checkbox"
          checked={form.verified}
          onChange={(event) => setForm((current) => ({ ...current, verified: event.target.checked }))}
        />
        <span>I checked this against a named source</span>
      </label>
      {form.verified && (
        <>
          <Input label="Source" required hint="For example: the operator's timetable, or a government road list." value={form.sourceName} onChange={set("sourceName")} />
          <Input label="Source web address (optional)" value={form.sourceUrl} onChange={set("sourceUrl")} />
        </>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}

/** Route legs: travel between two destinations, with where each number came from. */
export default function RouteLegsTable({ legs, onSaved, onRemoved }) {
  const [editing, setEditing] = useState(undefined); // undefined = closed, null = new, object = edit
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await deleteRouteLegRequest(removing.id);
      onRemoved(removing.id);
      toast.info("Route leg deleted.");
      setRemoving(null);
    } catch (failure) {
      toast.error(describeError(failure));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "pair",
      label: "Pair",
      rowHeader: true,
      sortable: true,
      sortValue: (row) => `${row.from} ${row.to}`,
      render: (row) => (
        <div>
          <p className="cell-title">
            {row.from} - {row.to}
          </p>
          <p className="cell-sub">{row.note || "—"}</p>
        </div>
      ),
    },
    { key: "mode", label: "Mode", sortable: true, render: (row) => (row.mode === "flight" ? "Flight" : "Road") },
    {
      key: "distanceKm",
      label: "Distance / fare",
      sortable: true,
      render: (row) => (row.mode === "flight" ? `${formatCurrency(row.fare)}, ${row.hours} h` : `${row.distanceKm} km`),
    },
    { key: "method", label: "Origin", sortable: true, render: (row) => METHOD_TEXT[row.method] || row.method },
    { key: "confidence", label: "Confidence", sortable: true, render: (row) => row.confidence },
    {
      key: "verificationStatus",
      label: "Status",
      sortable: true,
      render: (row) =>
        row.verificationStatus === "verified" ? (
          <Badge variant="success" icon={<FiCheckCircle />}>
            Verified
          </Badge>
        ) : (
          <Badge variant="warning">Estimate</Badge>
        ),
    },
    {
      key: "actions",
      label: "Actions",
      hideLabel: true,
      render: (row) => (
        <div className="table__actions">
          <Button size="sm" variant="ghost" iconOnly onClick={() => setEditing(row)} aria-label="Edit this route leg" title="Edit">
            <FiEdit2 aria-hidden="true" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            className="table__delete"
            onClick={() => setRemoving(row)}
            aria-label="Delete this route leg"
            title="Delete…"
          >
            <FiTrash2 aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="admin-toolbar">
        <Button size="sm" leftIcon={<FiPlus />} onClick={() => setEditing(null)}>
          Add route leg
        </Button>
      </div>

      <DataTable
        caption="Route legs between destinations"
        columns={columns}
        rows={legs}
        getSearchText={(row) => `${row.from} ${row.to} ${row.note}`}
        searchLabel="Search route legs"
        searchPlaceholder="Search by destination"
        itemLabel="legs"
        pageSize={10}
        initialSort={{ key: "pair", direction: "asc" }}
        filters={[
          { id: "mode", label: "Mode", options: MODES, match: (row, value) => row.mode === value },
          {
            id: "status",
            label: "Status",
            options: [
              { value: "verified", label: "Verified" },
              { value: "estimated", label: "Estimate" },
            ],
            match: (row, value) => row.verificationStatus === value,
          },
        ]}
        emptyState={{ title: "No route legs yet", description: "Run npm run seed:routes in the server folder." }}
      />

      {editing !== undefined && (
        <LegModal
          key={editing?.id ?? "new"}
          leg={editing}
          onClose={() => setEditing(undefined)}
          onSaved={(saved) => {
            setEditing(undefined);
            onSaved(saved);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(removing)}
        title="Delete this route leg?"
        message={
          removing
            ? `${removing.from} - ${removing.to} (${removing.mode}) will be removed. Trips will use the built-in estimate for this pair again.`
            : ""
        }
        confirmLabel="Delete"
        loading={busy}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
