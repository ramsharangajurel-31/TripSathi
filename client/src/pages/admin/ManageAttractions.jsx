import { useState } from "react";
import { toast } from "react-toastify";
import { FiEdit2, FiFlag, FiInfo, FiPlus, FiToggleLeft, FiToggleRight, FiTrash2, FiUpload } from "react-icons/fi";
import { Link, useSearchParams } from "react-router-dom";

import PageHeader from "../../components/common/PageHeader";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import ErrorState from "../../components/common/ErrorState";
import SkeletonLoader from "../../components/common/SkeletonLoader";
import AttractionFormModal from "../../components/admin/AttractionFormModal";
import DataTable from "../../components/admin/DataTable";
import ImportLocationsModal from "../../components/admin/ImportLocationsModal";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { useAdminAttractions, useAdminDestinations } from "../../hooks/useAdminCatalog";
import { describeError, setAttractionLocationRequest, setAttractionStatusRequest } from "../../services/adminApi";
import { runBatch } from "../../utils/runBatch";
import usePageTitle from "../../hooks/usePageTitle";
import { ATTRACTION_TYPES } from "../../data/adminData";
import { ADMIN_PATHS } from "../../data/adminNavigation";
import { describeEntryFee } from "../../utils/attractionForm";
import { formatCurrency } from "../../utils/formatCurrency";

const feeText = (fee) => describeEntryFee(fee, formatCurrency);

/** Admin page: list, search, filter, add, edit, hide and delete attractions. */
export default function ManageAttractions() {
  usePageTitle("Manage attractions");

  const { items: attractions, loading, error, reload, create, update, setStatus, remove } = useAdminAttractions();
  const { items: destinations, loading: loadingDestinations } = useAdminDestinations();
  const [importing, setImporting] = useState(false);
  const [searchParams] = useSearchParams();
  const check = searchParams.get("check");

  const [editor, setEditor] = useState(null); // { mode, attraction?, key }
  const [pendingDelete, setPendingDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const canAdd = destinations.length > 0;

  const openEditor = (config) => setEditor({ ...config, key: `${config.mode}-${Date.now()}` });

  const handleSave = async (data) => {
    if (busy) return;
    setBusy(true);
    const result = editor.mode === "add" ? await create(data) : await update(editor.attraction.id, data);
    setBusy(false);

    if (!result.ok) {
      toast.error(result.error); // the form stays open so nothing typed is lost
      return;
    }
    toast.success(`"${data.name}" ${editor.mode === "add" ? "added" : "updated"}.`);
    setEditor(null);
  };

  const toggleStatus = async (row) => {
    const next = row.status === "active" ? "inactive" : "active";

    setBusy(true);
    const result = await setStatus(row.id, next);
    setBusy(false);

    if (!result.ok) toast.error(result.error);
    else if (next === "inactive") toast.info(`"${row.name}" is hidden from travelers.`);
    else toast.success(`"${row.name}" is visible to travelers again.`);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;

    setBusy(true);
    const result = await remove(pendingDelete.id);
    setBusy(false);

    if (result.ok) toast.info(`"${pendingDelete.name}" deleted.`);
    else toast.error(result.error);
    setPendingDelete(null);
  };

  const columns = [
    {
      key: "name",
      label: "Attraction",
      rowHeader: true,
      sortable: true,
      sortValue: (row) => row.name.toLowerCase(),
      render: (row) => (
        <div>
          <p className="cell-title">{row.name}</p>
          {row.description && <p className="cell-sub">{row.description}</p>}
        </div>
      ),
    },
    {
      key: "destination",
      label: "Destination",
      sortable: true,
      sortValue: (row) => row.destinationName.toLowerCase(),
      render: (row) => row.destinationName,
    },
    {
      key: "type",
      label: "Type",
      sortable: true,
      render: (row) => <Badge variant="neutral">{row.type}</Badge>,
    },
    {
      key: "entryFee",
      label: "Entry fee",
      sortable: true,
      sortValue: (row) => row.entryFee,
      render: (row) => feeText(row.entryFee),
    },
    {
      key: "status",
      label: "Visibility",
      sortable: true,
      render: (row) => (
        <Badge variant={row.status === "active" ? "success" : "warning"}>
          {row.status === "active" ? "Visible" : "Hidden"}
        </Badge>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      hideLabel: true,
      render: (row) => {
        const visible = row.status === "active";

        return (
          <div className="table__actions">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onClick={() => openEditor({ mode: "edit", attraction: row })}
              aria-label={`Edit ${row.name}`}
              title="Edit"
            >
              <FiEdit2 aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              disabled={busy}
              onClick={() => toggleStatus(row)}
              aria-label={visible ? `Hide ${row.name} from travelers` : `Show ${row.name} to travelers`}
              title={visible ? "Hide from travelers" : "Show to travelers"}
            >
              {visible ? <FiToggleRight aria-hidden="true" /> : <FiToggleLeft aria-hidden="true" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              disabled={busy}
              onClick={() => setPendingDelete(row)}
              aria-label={`Delete ${row.name}`}
              title="Delete…"
              className="table__delete"
            >
              <FiTrash2 aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  const filters = [
    {
      id: "destination",
      label: "Destination",
      options: [...destinations]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((item) => ({ value: item.id, label: item.name })),
      match: (row, value) => row.destinationId === value,
    },
    {
      id: "type",
      label: "Type",
      options: ATTRACTION_TYPES.map((type) => ({ value: type, label: type })),
      match: (row, value) => row.type === value,
    },
    {
      id: "visibility",
      label: "Visibility",
      options: [
        { value: "active", label: "Visible" },
        { value: "inactive", label: "Hidden" },
      ],
      match: (row, value) => row.status === value,
    },
    {
      id: "fee",
      label: "Entry fee",
      options: [
        { value: "paid", label: "Paid" },
        { value: "free", label: "Free" },
        { value: "unknown", label: "Unknown" },
      ],
      match: (row, value) => {
        if (value === "unknown") return row.entryFee === null || row.entryFee === undefined;
        if (value === "free") return row.entryFee === 0;
        return row.entryFee > 0;
      },
    },
    {
      id: "quality",
      label: "Data check",
      options: [
        { value: "location", label: "No map location" },
        { value: "estimate", label: "Not verified" },
      ],
      match: (row, value) => (value === "location" ? !row.location : row.verificationStatus !== "verified"),
    },
  ];


  // Hide or show many rows at once (a few requests at a time, then one reload).
  const runStatus = async (rows, status) => {
    const { done, failed } = await runBatch(rows, (row) => setAttractionStatusRequest(row.id, status));
    reload();
    if (done > 0) toast.success(`${done} ${status === "inactive" ? "hidden from travelers" : "visible to travelers again"}.`);
    if (failed.length > 0) toast.error(`${failed.length} could not be changed: ${describeError(failed[0].error)}`);
  };

  const bulkActions = [
    { id: "hide", label: "Hide", onRun: (rows) => runStatus(rows, "inactive") },
    { id: "show", label: "Show", onRun: (rows) => runStatus(rows, "active") },
  ];

  const exportColumns = [
    { label: "Name", value: (row) => row.name },
    { label: "Destination", value: (row) => row.destinationName },
    { label: "Type", value: (row) => row.type },
    { label: "Entry fee (NPR)", value: (row) => row.entryFee },
    { label: "Latitude", value: (row) => row.location?.coordinates?.[1] },
    { label: "Longitude", value: (row) => row.location?.coordinates?.[0] },
    { label: "Verification", value: (row) => row.verificationStatus },
    { label: "Visible", value: (row) => (row.status === "active" ? "yes" : "no") },
  ];

  const showLoading = (loading && attractions.length === 0) || (loadingDestinations && destinations.length === 0);
  const showError = Boolean(error) && attractions.length === 0;

  return (
    <>
      <PageHeader
        title="Manage attractions"
        subtitle="Places and sights within each destination. Hidden attractions disappear from the traveler pages."
        breadcrumbs={[{ label: "Admin", to: ADMIN_PATHS.home }, { label: "Attractions" }]}
        actions={
          <>
            <Button variant="secondary" leftIcon={<FiUpload />} onClick={() => setImporting(true)} disabled={showLoading || showError}>
              Import locations
            </Button>
            <Button leftIcon={<FiPlus />} onClick={() => openEditor({ mode: "add" })} disabled={!canAdd}>
              Add attraction
            </Button>
          </>
        }
      />

      {!showLoading && !canAdd && (
        <div className="alert alert--warning admin-notice" role="status">
          <FiInfo className="alert__icon" size={18} aria-hidden="true" />
          <span>
            Attractions belong to a destination. <Link to={ADMIN_PATHS.destinations}>Add a destination</Link> first.
          </span>
        </div>
      )}

      {showLoading ? (
        <SkeletonLoader variant="list" rows={5} />
      ) : showError ? (
        <ErrorState title="Could not load the attractions" message={error.message} onRetry={reload} />
      ) : (
        <DataTable
          caption="Attractions"
          columns={columns}
          rows={attractions}
          getSearchText={(row) => `${row.name} ${row.destinationName} ${row.type} ${row.description || ""}`}
          searchLabel="Search attractions"
          searchPlaceholder="Search by name, destination or type"
          filters={filters}
          initialFilters={{ ...(check && { quality: check }), ...(searchParams.get("fee") && { fee: searchParams.get("fee") }) }}
          bulkActions={bulkActions}
          exportFile="attractions"
          exportColumns={exportColumns}
          initialSort={{ key: "name", direction: "asc" }}
          pageSize={10}
          itemLabel="attractions"
          emptyState={{
            icon: <FiFlag />,
            title: "No attractions",
            message: canAdd
              ? "Add an attraction to one of your destinations."
              : "Add a destination first, then attractions can be added to it.",
            actionLabel: canAdd ? "Add attraction" : undefined,
            onAction: canAdd ? () => openEditor({ mode: "add" }) : undefined,
          }}
        />
      )}

      {importing && (
        <ImportLocationsModal
          kind="attractions"
          rows={attractions}
          save={(row, location) => setAttractionLocationRequest(row.id, location)}
          onDone={reload}
          onClose={() => setImporting(false)}
        />
      )}

      {editor && (
        <AttractionFormModal
          key={editor.key}
          mode={editor.mode}
          attraction={editor.attraction}
          destinations={destinations}
          others={attractions.filter((item) => item.id !== editor.attraction?.id)}
          onSave={handleSave}
          onClose={() => setEditor(null)}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        loading={busy}
        title="Delete this attraction?"
        message={
          pendingDelete
            ? `"${pendingDelete.name}" in ${pendingDelete.destinationName} will be removed. This cannot be undone. To keep it but stop travelers seeing it, hide it instead.`
            : ""
        }
        confirmLabel="Delete attraction"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
