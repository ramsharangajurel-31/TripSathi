import { useState } from "react";
import { toast } from "react-toastify";
import { FiCheckCircle, FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";

import Modal from "../common/Modal";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Select from "../ui/Select";
import DataTable from "./DataTable";
import { describeError, updateRiskProfileRequest } from "../../services/adminApi";

const HAZARD_TYPES = [
  { value: "monsoon-road", label: "Monsoon and roads" },
  { value: "snow-cold", label: "Snow and cold" },
  { value: "flight-weather", label: "Flight weather" },
  { value: "landslide", label: "Landslide" },
  { value: "other", label: "Other" },
];
const SEVERITIES = [
  { value: "moderate", label: "Moderate" },
  { value: "high", label: "High" },
  { value: "severe", label: "Severe" },
];

const parseMonths = (text) => {
  const parts = text.split(/[\s,]+/).filter(Boolean).map(Number);
  return parts.every((month) => Number.isInteger(month) && month >= 1 && month <= 12) ? [...new Set(parts)] : null;
};

const toForm = (profile) => ({
  remote: profile.remote,
  flightDependent: profile.flightDependent,
  closedMonths: (profile.closedMonths || []).join(", "),
  closedNote: profile.closedNote || "",
  hazards: (profile.hazards || []).map((item) => ({ ...item, months: item.months.join(", ") })),
  permits: (profile.permits || []).map((item) => ({ ...item })),
  verified: profile.verificationStatus === "verified",
  sourceName: profile.dataSource?.name || "",
  sourceUrl: profile.dataSource?.url || "",
});

function EditModal({ profile, onClose, onSaved }) {
  const [form, setForm] = useState(() => toForm(profile));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const flag = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.checked }));
  const change = (list, index, key, value) =>
    setForm((current) => ({ ...current, [list]: current[list].map((item, at) => (at === index ? { ...item, [key]: value } : item)) }));
  const remove = (list, index) => setForm((current) => ({ ...current, [list]: current[list].filter((_, at) => at !== index) }));

  const save = async () => {
    const closedMonths = parseMonths(form.closedMonths);
    if (closedMonths === null) return setError("Closed months must be numbers from 1 to 12, for example: 12, 1, 2.");

    const hazards = [];
    for (const item of form.hazards) {
      const months = parseMonths(item.months);
      if (!months || months.length === 0) return setError("Every hazard needs months from 1 to 12.");
      hazards.push({ type: item.type, months, severity: item.severity, note: item.note.trim() });
    }

    const changes = {
      remote: form.remote,
      flightDependent: form.flightDependent,
      closedMonths,
      closedNote: form.closedNote.trim(),
      hazards,
      permits: form.permits.map((item) => ({ name: item.name.trim(), restricted: Boolean(item.restricted), note: (item.note || "").trim() })),
    };
    if (form.verified) {
      changes.verificationStatus = "verified";
      changes.dataSource = { name: form.sourceName.trim(), ...(form.sourceUrl.trim() && { url: form.sourceUrl.trim() }) };
    } else {
      changes.verificationStatus = "estimated";
    }

    setSaving(true);
    setError("");
    try {
      onSaved(await updateRiskProfileRequest(profile.id, changes));
      toast.success(`${profile.destination} saved.`);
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
      title={`Risk profile: ${profile.destination}`}
      size="lg"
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
      <p className="wizard__note">Planning notes, not live advisories. Months are numbers: 1 is January, 12 is December.</p>

      <label className="check">
        <input type="checkbox" checked={form.remote} onChange={flag("remote")} />
        <span>Remote area</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={form.flightDependent} onChange={flag("flightDependent")} />
        <span>Usually reached by air (flights are often delayed by weather)</span>
      </label>

      <Input label="Closed or unreachable in months" hint="Leave empty if it is open all year. A trip in these months cannot work." value={form.closedMonths} onChange={set("closedMonths")} />
      <Input label="Why it is closed" value={form.closedNote} onChange={set("closedNote")} />

      <h3 className="admin-subhead">Hazards</h3>
      {form.hazards.map((item, index) => (
        <div key={`hazard-${index}`} className="admin-repeat">
          <Select label="Type" options={HAZARD_TYPES} value={item.type} onChange={(event) => change("hazards", index, "type", event.target.value)} />
          <Select label="Severity" options={SEVERITIES} value={item.severity} onChange={(event) => change("hazards", index, "severity", event.target.value)} />
          <Input label="Months" value={item.months} onChange={(event) => change("hazards", index, "months", event.target.value)} />
          <Input label="Note" value={item.note} onChange={(event) => change("hazards", index, "note", event.target.value)} />
          <Button size="sm" variant="outline-danger" leftIcon={<FiTrash2 />} onClick={() => remove("hazards", index)}>
            Remove
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        leftIcon={<FiPlus />}
        disabled={form.hazards.length >= 12}
        onClick={() => setForm((current) => ({ ...current, hazards: [...current.hazards, { type: "other", severity: "moderate", months: "", note: "" }] }))}
      >
        Add hazard
      </Button>

      <h3 className="admin-subhead">Permits to arrange</h3>
      {form.permits.map((item, index) => (
        <div key={`permit-${index}`} className="admin-repeat">
          <Input label="Permit" value={item.name} onChange={(event) => change("permits", index, "name", event.target.value)} />
          <Input label="Note" value={item.note || ""} onChange={(event) => change("permits", index, "note", event.target.value)} />
          <label className="check">
            <input type="checkbox" checked={Boolean(item.restricted)} onChange={(event) => change("permits", index, "restricted", event.target.checked)} />
            <span>Restricted area</span>
          </label>
          <Button size="sm" variant="outline-danger" leftIcon={<FiTrash2 />} onClick={() => remove("permits", index)}>
            Remove
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        leftIcon={<FiPlus />}
        disabled={form.permits.length >= 6}
        onClick={() => setForm((current) => ({ ...current, permits: [...current.permits, { name: "", restricted: false, note: "" }] }))}
      >
        Add permit
      </Button>

      <label className="check">
        <input type="checkbox" checked={form.verified} onChange={flag("verified")} />
        <span>I checked this profile against a named source</span>
      </label>
      {form.verified && (
        <>
          <Input label="Source" required hint="Who published it, for example: Nepal Tourism Board notice, or a licensed agency." value={form.sourceName} onChange={set("sourceName")} />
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

/** Risk profiles: hazards, closures and permits for each destination. */
export default function RiskProfilesTable({ profiles, onChanged }) {
  const [editing, setEditing] = useState(null);

  const columns = [
    {
      key: "destination",
      label: "Destination",
      rowHeader: true,
      sortable: true,
      render: (row) => (
        <div>
          <p className="cell-title">{row.destination}</p>
          <p className="cell-sub">{[row.remote && "remote", row.flightDependent && "by air"].filter(Boolean).join(", ") || "—"}</p>
        </div>
      ),
    },
    { key: "hazards", label: "Hazards", sortable: true, sortValue: (row) => row.hazards.length, render: (row) => row.hazards.length },
    { key: "permits", label: "Permits", sortable: true, sortValue: (row) => row.permits.length, render: (row) => row.permits.length },
    { key: "closed", label: "Closed months", render: (row) => (row.closedMonths.length ? row.closedMonths.join(", ") : "—") },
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
          <Badge variant="warning">Draft, awaiting review</Badge>
        ),
    },
    {
      key: "actions",
      label: "Actions",
      hideLabel: true,
      render: (row) => (
        <Button size="sm" variant="secondary" leftIcon={<FiEdit2 />} onClick={() => setEditing(row)}>
          Edit
        </Button>
      ),
    },
  ];

  return (
    <>
      <DataTable
        caption="Risk profiles by destination"
        columns={columns}
        rows={profiles}
        getSearchText={(row) => row.destination}
        searchLabel="Search risk profiles"
        searchPlaceholder="Search by destination"
        itemLabel="profiles"
        pageSize={10}
        initialSort={{ key: "destination", direction: "asc" }}
        filters={[
          {
            id: "status",
            label: "Status",
            options: [
              { value: "verified", label: "Verified" },
              { value: "estimated", label: "Draft" },
            ],
            match: (row, value) => row.verificationStatus === value,
          },
        ]}
        emptyState={{ title: "No risk profiles loaded", description: "Run npm run seed:risk in the server folder." }}
      />
      {editing && (
        <EditModal
          key={editing.id}
          profile={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            onChanged(saved);
          }}
        />
      )}
    </>
  );
}
