import { useState } from "react";
import { toast } from "react-toastify";
import { FiCheckCircle, FiEdit2 } from "react-icons/fi";

import Modal from "../common/Modal";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Input from "../ui/Input";
import DataTable from "./DataTable";
import { describeError, updateProtectedAreaRequest } from "../../services/adminApi";
import { formatCurrency } from "../../utils/formatCurrency";

const FEE_FIELDS = [
  { key: "nepali", label: "Nepali citizen (NPR)" },
  { key: "saarc", label: "SAARC national (NPR)" },
  { key: "foreigner", label: "Other foreign national (NPR)" },
];

const toForm = (area) => ({
  nepali: String(area.fees.nepali),
  saarc: String(area.fees.saarc),
  foreigner: String(area.fees.foreigner),
  sourceName: area.dataSource?.name || "",
  sourceUrl: area.dataSource?.url || "",
  verified: area.verificationStatus === "verified",
});

const whole = (text) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : null);

function EditModal({ area, onClose, onSaved }) {
  const [form, setForm] = useState(() => toForm(area));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    const fees = Object.fromEntries(FEE_FIELDS.map((field) => [field.key, whole(form[field.key])]));
    if (Object.values(fees).some((value) => value === null)) {
      setError("Each fee must be a whole number of rupees.");
      return;
    }

    const changes = { fees };
    if (form.verified) {
      changes.verificationStatus = "verified";
      changes.dataSource = { name: form.sourceName.trim(), ...(form.sourceUrl.trim() && { url: form.sourceUrl.trim() }) };
    } else {
      changes.verificationStatus = "estimated";
    }

    setSaving(true);
    setError("");
    try {
      onSaved(await updateProtectedAreaRequest(area.id, changes));
      toast.success(`${area.name} saved.`);
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={area.name}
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
      <p className="wizard__note">Fees are per person, once per entry, without VAT. Children under {area.childFreeBelowAge} are free.</p>

      {FEE_FIELDS.map((field) => (
        <Input key={field.key} label={field.label} inputMode="numeric" value={form[field.key]} onChange={set(field.key)} />
      ))}

      <label className="check">
        <input
          type="checkbox"
          checked={form.verified}
          onChange={(event) => setForm((current) => ({ ...current, verified: event.target.checked }))}
        />
        <span>I checked these fees against an official source today</span>
      </label>

      {form.verified && (
        <>
          <Input
            label="Source"
            required
            hint="Who published it, for example: DNPWC counter, Bhrikutimandap, or the Nepal Gazette notice."
            value={form.sourceName}
            onChange={set("sourceName")}
          />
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

/** Park entry fees: shows each area's fees and lets an administrator correct and verify them. */
export default function ParkFeesTable({ areas, onChanged }) {
  const [editing, setEditing] = useState(null);

  const columns = [
    {
      key: "name",
      label: "Area",
      rowHeader: true,
      sortable: true,
      sortValue: (row) => row.name.toLowerCase(),
      render: (row) => (
        <div>
          <p className="cell-title">{row.name}</p>
          <p className="cell-sub">{row.destinations.length > 0 ? row.destinations.join(", ") : "No destination linked"}</p>
        </div>
      ),
    },
    { key: "nepali", label: "Nepali", render: (row) => formatCurrency(row.fees.nepali), sortValue: (row) => row.fees.nepali, sortable: true },
    { key: "saarc", label: "SAARC", render: (row) => formatCurrency(row.fees.saarc), sortValue: (row) => row.fees.saarc, sortable: true },
    { key: "foreigner", label: "Foreign", render: (row) => formatCurrency(row.fees.foreigner), sortValue: (row) => row.fees.foreigner, sortable: true },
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
          <Badge variant="warning">Awaiting verification</Badge>
        ),
    },
    { key: "checkedOn", label: "Checked", render: (row) => row.checkedOn || "—" },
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
        caption="Park and conservation-area entry fees"
        columns={columns}
        rows={areas}
        getSearchText={(row) => `${row.name} ${row.destinations.join(" ")}`}
        searchLabel="Search park fees"
        searchPlaceholder="Search by area or destination"
        itemLabel="areas"
        pageSize={10}
        initialSort={{ key: "name", direction: "asc" }}
        filters={[
          {
            id: "status",
            label: "Status",
            options: [
              { value: "verified", label: "Verified" },
              { value: "estimated", label: "Awaiting verification" },
            ],
            match: (row, value) => row.verificationStatus === value,
          },
        ]}
        emptyState={{ title: "No park fees loaded", description: "Run npm run seed:parks in the server folder." }}
      />
      {editing && (
        <EditModal
          key={editing.id}
          area={editing}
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
