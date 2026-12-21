import { useState } from "react";
import { toast } from "react-toastify";
import { FiCheckCircle, FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";

import Modal from "../common/Modal";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Select from "../ui/Select";
import DataTable from "./DataTable";
import { createFestivalRequest, describeError, updateFestivalRequest } from "../../services/adminApi";
import { currentYearInNepal } from "../../utils/season";

const DATE_STATUSES = [
  { value: "official", label: "Official (from a government notice)" },
  { value: "calculated", label: "Calculated (from a published almanac or rule)" },
  { value: "approximate", label: "Approximate (may move)" },
  { value: "unconfirmed", label: "Unconfirmed (no date yet)" },
];
const RECORD_STATUSES = [
  { value: "active", label: "Active (shown to travelers)" },
  { value: "inactive", label: "Hidden" },
];

const parseList = (text) => text.split(/[\s,]+/).filter(Boolean);
const parseMonths = (text) => {
  const parts = parseList(text).map(Number);
  return parts.length > 0 && parts.every((month) => Number.isInteger(month) && month >= 1 && month <= 12) && new Set(parts).size === parts.length
    ? parts
    : null;
};

const blankOccurrence = () => ({
  year: String(currentYearInNepal()),
  label: "",
  scope: "",
  status: "official",
  startDate: "",
  endDate: "",
  sourceName: "",
  sourceUrl: "",
  checkedOn: "",
  approved: false,
  reviewedOn: "",
  note: "",
});

const toForm = (festival) =>
  festival
    ? {
        name: festival.name,
        usualTiming: festival.usualTiming,
        blurb: festival.blurb,
        tip: festival.tip || "",
        months: festival.months.join(", "),
        places: (festival.places || []).join(", "),
        status: festival.status,
        occurrences: (festival.occurrences || []).map((item) => ({
          year: String(item.year),
          label: item.label || "",
          scope: item.scope || "",
          status: item.status,
          startDate: item.startDate || "",
          endDate: item.endDate || "",
          sourceName: item.sourceName || "",
          sourceUrl: item.sourceUrl || "",
          checkedOn: item.checkedOn || "",
          approved: item.reviewState === "approved",
          reviewedOn: item.reviewedOn || "",
          note: item.note || "",
        })),
      }
    : { name: "", usualTiming: "", blurb: "", tip: "", months: "", places: "", status: "active", occurrences: [] };

// Empty optional fields are left out, so clearing a box clears the value.
function toOccurrenceBody(item) {
  const body = { year: Number(item.year), status: item.status, reviewState: item.approved ? "approved" : "pending" };
  for (const key of ["label", "scope", "startDate", "endDate", "sourceName", "sourceUrl", "checkedOn", "note"]) {
    const value = item[key].trim();
    if (value) body[key] = value;
  }
  if (item.approved && item.reviewedOn) body.reviewedOn = item.reviewedOn;
  return body;
}

function EditModal({ festival, onClose, onSaved }) {
  const [form, setForm] = useState(() => toForm(festival));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const change = (index, key, value) =>
    setForm((current) => ({
      ...current,
      occurrences: current.occurrences.map((item, at) => (at === index ? { ...item, [key]: value } : item)),
    }));
  const remove = (index) => setForm((current) => ({ ...current, occurrences: current.occurrences.filter((_, at) => at !== index) }));

  const save = async () => {
    const months = parseMonths(form.months);
    if (months === null) return setError("Months must be numbers from 1 to 12 without repeats, for example: 9, 10.");

    const body = {
      name: form.name.trim(),
      usualTiming: form.usualTiming.trim(),
      blurb: form.blurb.trim(),
      tip: form.tip.trim(),
      months,
      places: parseList(form.places.toLowerCase()),
      status: form.status,
      occurrences: form.occurrences.map(toOccurrenceBody),
    };

    setSaving(true);
    setError("");
    try {
      const saved = festival ? await updateFestivalRequest(festival.id, body) : await createFestivalRequest(body);
      onSaved(saved);
      toast.success(`${saved.name} saved.`);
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
      title={festival ? `Festival: ${festival.name}` : "New festival"}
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
      <p className="wizard__note">
        Enter an exact date only when a published source gives it, and name the source. Without a dated entry, travelers see only the usual months,
        marked approximate. Nothing is deleted: hide a festival instead.
      </p>

      <Input label="Name" required value={form.name} onChange={set("name")} />
      <Input label="Usual timing" required hint="Shown when there is no dated entry, for example: September or October (about 15 days)." value={form.usualTiming} onChange={set("usualTiming")} />
      <Input label="Description" required as="textarea" rows={3} value={form.blurb} onChange={set("blurb")} />
      <Input label="Tip (optional)" value={form.tip} onChange={set("tip")} />
      <Input label="Usual months" required hint="Numbers: 1 is January, 12 is December. For example: 9, 10." value={form.months} onChange={set("months")} />
      <Input label="Places to plan around" hint="Destination slugs, the first one that exists is used. For example: gorkha, bhaktapur." value={form.places} onChange={set("places")} />
      <Select label="Visibility" options={RECORD_STATUSES} value={form.status} onChange={set("status")} />

      <h3 className="admin-subhead">Dated entries</h3>
      {form.occurrences.length === 0 && <p className="wizard__note">None yet: travelers see the usual months, marked approximate.</p>}
      {form.occurrences.map((item, index) => (
        <div key={`occurrence-${index}`} className="admin-repeat">
          <Input label="Year" type="number" value={item.year} onChange={(event) => change(index, "year", event.target.value)} />
          <Select label="Date status" options={DATE_STATUSES} value={item.status} onChange={(event) => change(index, "status", event.target.value)} />
          <Input label="What this date is" hint="For example: Ghatasthapana" value={item.label} onChange={(event) => change(index, "label", event.target.value)} />
          <Input label="Who it applies to" hint="For example: National public holiday" value={item.scope} onChange={(event) => change(index, "scope", event.target.value)} />
          <Input label="First day" type="date" value={item.startDate} onChange={(event) => change(index, "startDate", event.target.value)} />
          <Input label="Last day (optional)" type="date" value={item.endDate} onChange={(event) => change(index, "endDate", event.target.value)} />
          <Input label="Source" hint="Required for official and calculated dates." value={item.sourceName} onChange={(event) => change(index, "sourceName", event.target.value)} />
          <Input label="Source web address (optional)" value={item.sourceUrl} onChange={(event) => change(index, "sourceUrl", event.target.value)} />
          <Input label="Day the source was checked" type="date" value={item.checkedOn} onChange={(event) => change(index, "checkedOn", event.target.value)} />
          <Input label="Note (optional)" value={item.note} onChange={(event) => change(index, "note", event.target.value)} />
          <label className="check">
            <input type="checkbox" checked={item.approved} onChange={(event) => change(index, "approved", event.target.checked)} />
            <span>I checked this date against the source myself{item.approved && item.reviewedOn ? ` (approved ${item.reviewedOn})` : ""}</span>
          </label>
          <Button size="sm" variant="outline-danger" leftIcon={<FiTrash2 />} onClick={() => remove(index)}>
            Remove this entry
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        leftIcon={<FiPlus />}
        disabled={form.occurrences.length >= 40}
        onClick={() => setForm((current) => ({ ...current, occurrences: [...current.occurrences, blankOccurrence()] }))}
      >
        Add a dated entry
      </Button>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}

/** Festivals and their dated occurrences, with who still has to check each date. */
export default function FestivalsTable({ festivals, onChanged }) {
  const [editing, setEditing] = useState(null); // a festival, "new", or null

  const dated = (row) => row.occurrences.filter((item) => item.status !== "unconfirmed" && item.startDate);
  const pending = (row) => dated(row).filter((item) => item.reviewState !== "approved").length;

  const columns = [
    {
      key: "name",
      label: "Festival",
      rowHeader: true,
      sortable: true,
      render: (row) => (
        <div>
          <p className="cell-title">{row.name}</p>
          <p className="cell-sub">{row.usualTiming}</p>
        </div>
      ),
    },
    { key: "dated", label: "Dated entries", sortable: true, sortValue: (row) => dated(row).length, render: (row) => dated(row).length },
    {
      key: "review",
      label: "Dates",
      sortable: true,
      sortValue: (row) => pending(row),
      render: (row) => {
        if (dated(row).length === 0) return <Badge variant="neutral">Approximate months only</Badge>;
        return pending(row) > 0 ? (
          <Badge variant="warning">{pending(row)} awaiting check</Badge>
        ) : (
          <Badge variant="success" icon={<FiCheckCircle />}>
            All checked
          </Badge>
        );
      },
    },
    {
      key: "status",
      label: "Visibility",
      sortable: true,
      render: (row) => (row.status === "active" ? <Badge variant="success">Shown</Badge> : <Badge variant="neutral">Hidden</Badge>),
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
      <div className="admin-toolbar">
        <Button size="sm" leftIcon={<FiPlus />} onClick={() => setEditing("new")}>
          New festival
        </Button>
      </div>

      <DataTable
        caption="Festivals and their dated entries"
        columns={columns}
        rows={festivals}
        getSearchText={(row) => `${row.name} ${row.slug}`}
        searchLabel="Search festivals"
        searchPlaceholder="Search by name"
        itemLabel="festivals"
        pageSize={10}
        initialSort={{ key: "name", direction: "asc" }}
        filters={[
          {
            id: "dates",
            label: "Dates",
            options: [
              { value: "pending", label: "Awaiting check" },
              { value: "checked", label: "All checked" },
              { value: "none", label: "Months only" },
            ],
            match: (row, value) =>
              value === "none" ? dated(row).length === 0 : value === "pending" ? pending(row) > 0 : dated(row).length > 0 && pending(row) === 0,
          },
        ]}
        emptyState={{ title: "No festivals loaded", description: "Run npm run seed:festivals in the server folder, or add one." }}
      />

      {editing && (
        <EditModal
          festival={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            onChanged(saved);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
