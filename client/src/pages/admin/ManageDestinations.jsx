import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { FiEdit2, FiEye, FiMapPin, FiPlus, FiToggleLeft, FiToggleRight, FiTrash2, FiUpload } from "react-icons/fi";

import PageHeader from "../../components/common/PageHeader";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import ErrorState from "../../components/common/ErrorState";
import SafeImage from "../../components/common/SafeImage";
import SkeletonLoader from "../../components/common/SkeletonLoader";
import DataTable from "../../components/admin/DataTable";
import ImportLocationsModal from "../../components/admin/ImportLocationsModal";
import DestinationDetailsModal from "../../components/admin/DestinationDetailsModal";
import DestinationFormModal from "../../components/admin/DestinationFormModal";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { useAdminDestinations } from "../../hooks/useAdminCatalog";
import { describeError, setDestinationLocationRequest, setDestinationStatusRequest } from "../../services/adminApi";
import { runBatch } from "../../utils/runBatch";
import usePageTitle from "../../hooks/usePageTitle";
import { ADMIN_PATHS } from "../../data/adminNavigation";
import { INTERESTS } from "../../data/destinations";

const INTEREST_LABELS = Object.fromEntries(INTERESTS.map((item) => [item.id, item.label]));
const MAX_INTEREST_BADGES = 2;

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** Admin page: list, search, filter, add, edit, hide, view and delete destinations. */
export default function ManageDestinations() {
  usePageTitle("Manage destinations");

  const { items: destinations, loading, error, reload, create, update, setStatus, remove } = useAdminDestinations();
  const [searchParams] = useSearchParams();
  const check = searchParams.get("check");

  const [editor, setEditor] = useState(null); // { mode, destination?, key }
  const [viewingId, setViewingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  const countsOf = (row) => row.counts || { attractions: 0, activities: 0 };
  const viewing = destinations.find((item) => item.id === viewingId);

  const openEditor = (config) => setEditor({ ...config, key: `${config.mode}-${Date.now()}` });

  const handleSave = async (data) => {
    if (busy) return;
    setBusy(true);
    const result =
      editor.mode === "add"
        ? await create(data)
        : await update(editor.destination.id, data, editor.destination);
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

    if (result.ok) {
      const removed = result.result?.removed || { attractions: 0, activities: 0 };
      toast.info(
        `"${pendingDelete.name}" deleted, with ${plural(removed.attractions, "attraction", "attractions")} and ${plural(
          removed.activities,
          "activity",
          "activities"
        )}.`
      );
      if (viewingId === pendingDelete.id) setViewingId(null);
    } else {
      toast.error(result.error);
    }
    setPendingDelete(null);
  };

  const columns = [
    {
      key: "name",
      label: "Destination",
      rowHeader: true,
      sortable: true,
      sortValue: (row) => row.name.toLowerCase(),
      render: (row) => (
        <div className="table__cell-main">
          <span className="thumb">
            <SafeImage src={row.image} alt="" />
          </span>
          <div>
            <p className="cell-title">{row.name}</p>
            <p className="cell-sub">{row.tagline}</p>
          </div>
        </div>
      ),
    },
    { key: "province", label: "Province", sortable: true },
    {
      key: "interests",
      label: "Interests",
      render: (row) => {
        const shown = row.interests.slice(0, MAX_INTEREST_BADGES);
        const more = row.interests.length - shown.length;

        return (
          <div className="review-tags">
            {shown.map((id) => (
              <Badge key={id} variant="neutral">
                {INTEREST_LABELS[id] || id}
              </Badge>
            ))}
            {more > 0 && <Badge variant="neutral">+{more}</Badge>}
          </div>
        );
      },
    },
    {
      key: "recommendedDays",
      label: "Days",
      sortable: true,
      render: (row) => `${row.recommendedDays} ${row.recommendedDays === 1 ? "day" : "days"}`,
    },
    {
      key: "content",
      label: "Content",
      sortable: true,
      sortValue: (row) => countsOf(row).attractions + countsOf(row).activities,
      render: (row) => {
        const counts = countsOf(row);
        return `${plural(counts.attractions, "attraction", "attractions")} · ${plural(
          counts.activities,
          "activity",
          "activities"
        )}`;
      },
    },
    {
      key: "labels",
      label: "Labels",
      render: (row) =>
        row.popular || row.featured ? (
          <div className="review-tags">
            {row.popular && <Badge variant="primary">Popular</Badge>}
            {row.featured && <Badge variant="info">Featured</Badge>}
          </div>
        ) : (
          "—"
        ),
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
              onClick={() => setViewingId(row.id)}
              aria-label={`View ${row.name}`}
              title="View details"
            >
              <FiEye aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onClick={() => openEditor({ mode: "edit", destination: row })}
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

  const provinces = [...new Set(destinations.map((item) => item.province))].sort();

  const filters = [
    {
      id: "province",
      label: "Province",
      options: provinces.map((province) => ({ value: province, label: province })),
      match: (row, value) => row.province === value,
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
      id: "labels",
      label: "Labels",
      options: [
        { value: "popular", label: "Popular" },
        { value: "featured", label: "Featured" },
        { value: "none", label: "No label" },
      ],
      match: (row, value) => (value === "none" ? !row.popular && !row.featured : Boolean(row[value])),
    },
    {
      id: "quality",
      label: "Data check",
      options: [
        { value: "photo", label: "No photo" },
        { value: "location", label: "No map location" },
        { value: "estimate", label: "Not verified" },
      ],
      match: (row, value) =>
        value === "photo" ? !row.image : value === "location" ? !row.location : row.verificationStatus !== "verified",
    },
  ];


  // Hide or show many rows at once (a few requests at a time, then one reload).
  const runStatus = async (rows, status) => {
    const { done, failed } = await runBatch(rows, (row) => setDestinationStatusRequest(row.id, status));
    reload();
    if (done > 0) toast.success(`${done} ${status === "inactive" ? "hidden from travelers" : "visible to travelers again"}.`);
    if (failed.length > 0) toast.error(`${failed.length} could not be changed: ${describeError(failed[0].error)}`);
  };

  const bulkActions = [
    { id: "hide", label: "Hide", onRun: (rows) => runStatus(rows, "inactive") },
    { id: "show", label: "Show", onRun: (rows) => runStatus(rows, "active") },
  ];

  const exportColumns = [
    { label: "Slug", value: (row) => row.id },
    { label: "Name", value: (row) => row.name },
    { label: "Province", value: (row) => row.province },
    { label: "District", value: (row) => row.district },
    { label: "Category", value: (row) => row.category },
    { label: "Best season", value: (row) => row.bestSeason },
    { label: "Recommended days", value: (row) => row.recommendedDays },
    { label: "Cost per day (NPR)", value: (row) => row.costPerDay },
    { label: "Has photo", value: (row) => (row.image ? "yes" : "no") },
    { label: "Latitude", value: (row) => row.location?.coordinates?.[1] },
    { label: "Longitude", value: (row) => row.location?.coordinates?.[0] },
    { label: "Verification", value: (row) => row.verificationStatus },
    { label: "Visible", value: (row) => (row.status === "active" ? "yes" : "no") },
    { label: "Attractions", value: (row) => row.counts?.attractions },
    { label: "Activities", value: (row) => row.counts?.activities },
  ];

  const showLoading = loading && destinations.length === 0;
  const showError = Boolean(error) && destinations.length === 0;

  return (
    <>
      <PageHeader
        title="Manage destinations"
        subtitle="Places travelers can plan trips to. Hidden destinations disappear from the traveler pages and from planning."
        breadcrumbs={[{ label: "Admin", to: ADMIN_PATHS.home }, { label: "Destinations" }]}
        actions={
          <>
            <Button variant="secondary" leftIcon={<FiUpload />} onClick={() => setImporting(true)} disabled={showLoading || showError}>
              Import locations
            </Button>
            <Button leftIcon={<FiPlus />} onClick={() => openEditor({ mode: "add" })} disabled={showLoading || showError}>
              Add destination
            </Button>
          </>
        }
      />

      {showLoading ? (
        <SkeletonLoader variant="list" rows={5} />
      ) : showError ? (
        <ErrorState title="Could not load the destinations" message={error.message} onRetry={reload} />
      ) : (
        <DataTable
          caption="Destinations"
          columns={columns}
          rows={destinations}
          getSearchText={(row) => `${row.name} ${row.province} ${row.tagline}`}
          searchLabel="Search destinations"
          searchPlaceholder="Search by name, province or tagline"
          filters={filters}
          initialFilters={check ? { quality: check } : {}}
          bulkActions={bulkActions}
          exportFile="destinations"
          exportColumns={exportColumns}
          initialSort={{ key: "name", direction: "asc" }}
          pageSize={8}
          itemLabel="destinations"
          emptyState={{
            icon: <FiMapPin />,
            title: "No destinations",
            message: "Add a destination so travelers can plan trips to it.",
            actionLabel: "Add destination",
            onAction: () => openEditor({ mode: "add" }),
          }}
        />
      )}

      {importing && (
        <ImportLocationsModal
          kind="destinations"
          rows={destinations}
          save={(row, location) => setDestinationLocationRequest(row.id, location)}
          onDone={reload}
          onClose={() => setImporting(false)}
        />
      )}

      {editor && (
        <DestinationFormModal
          key={editor.key}
          mode={editor.mode}
          destination={editor.destination}
          others={destinations.filter((item) => item.id !== editor.destination?.id)}
          onSave={handleSave}
          onClose={() => setEditor(null)}
        />
      )}

      {viewing && (
        <DestinationDetailsModal
          key={viewing.id}
          destination={viewing}
          counts={countsOf(viewing)}
          onEdit={() => {
            setViewingId(null);
            openEditor({ mode: "edit", destination: viewing });
          }}
          onClose={() => setViewingId(null)}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        loading={busy}
        title="Delete this destination?"
        message={
          pendingDelete
            ? `"${pendingDelete.name}" will be removed together with its ${plural(
                countsOf(pendingDelete).attractions,
                "attraction",
                "attractions"
              )} and ${plural(
                countsOf(pendingDelete).activities,
                "activity",
                "activities"
              )}. This cannot be undone. Trips travelers already saved keep their own copy. To keep the data but stop travelers seeing it, hide the destination instead.`
            : ""
        }
        confirmLabel="Delete destination"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
