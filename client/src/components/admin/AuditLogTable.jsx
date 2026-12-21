import { useState } from "react";
import { FiChevronDown, FiChevronUp } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Badge from "../ui/Badge";
import Pagination from "../ui/Pagination";
import Input from "../ui/Input";
import Select from "../ui/Select";
import useServerQuery from "../../hooks/useServerQuery";
import { toast } from "react-toastify";
import { FiDownload } from "react-icons/fi";

import Button from "../ui/Button";
import { toApiError } from "../../services/api";
import { downloadAuditCsv, fetchAuditLog } from "../../services/adminApi";

const ENTITIES = [
  { value: "", label: "Everything" },
  { value: "destination", label: "Destinations" },
  { value: "attraction", label: "Attractions" },
  { value: "activity", label: "Activities" },
  { value: "protected-area", label: "Park fees" },
  { value: "route-leg", label: "Route legs" },
  { value: "risk-profile", label: "Risk profiles" },
  { value: "festival", label: "Festivals" },
  { value: "user", label: "Users" },
  { value: "audit-log", label: "Clean-ups of this history" },
];
const ACTIONS = [
  { value: "", label: "Any action" },
  { value: "create", label: "Created" },
  { value: "update", label: "Edited" },
  { value: "verify", label: "Verified" },
  { value: "status", label: "Status changed" },
  { value: "delete", label: "Deleted" },
];
const ACTION_BADGE = { create: "success", update: "info", verify: "success", status: "warning", delete: "danger" };
const ACTION_TEXT = Object.fromEntries(ACTIONS.filter((item) => item.value).map((item) => [item.value, item.label]));

const when = (value) =>
  new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Line({ item }) {
  const [open, setOpen] = useState(false);
  const hasDetails = item.changes.length > 0 || Boolean(item.note);

  return (
    <li className="audit-line">
      <div className="audit-line__head">
        <Badge variant={ACTION_BADGE[item.action] || "neutral"}>{ACTION_TEXT[item.action] || item.action}</Badge>
        <span className="audit-line__what">
          <strong>{item.label || item.entityId}</strong> <span className="cell-sub">({item.entity})</span>
        </span>
        <span className="cell-sub">
          {item.actorName || item.actorEmail || "Unknown"} · {when(item.createdAt)}
        </span>
        {hasDetails && (
          <button type="button" className="audit-line__toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? <FiChevronUp aria-hidden="true" /> : <FiChevronDown aria-hidden="true" />}
            {open ? "Hide details" : `Details${item.changes.length ? ` (${item.changes.length})` : ""}`}
          </button>
        )}
      </div>

      {open && (
        <div className="audit-line__details">
          {item.note && <p>{item.note}</p>}
          {item.changes.length > 0 && (
            <table className="cost-table">
              <caption className="sr-only">What changed</caption>
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  <th scope="col">Before</th>
                  <th scope="col">After</th>
                </tr>
              </thead>
              <tbody>
                {item.changes.map((change) => (
                  <tr key={change.field}>
                    <th scope="row">{change.field}</th>
                    <td>{change.from || "—"}</td>
                    <td>{change.to || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </li>
  );
}

/** The administrators' change history, read only. */
export default function AuditLogTable() {
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState("");
  const [draft, setDraft] = useState(""); // what is typed in the search box
  const [search, setSearch] = useState(""); // what is applied (on Enter or the Search button)

  const key = `audit|${page}|${entity}|${action}|${search}`;
  const { data, loading, error, reload } = useServerQuery(key, (signal) =>
    fetchAuditLog({ page, limit: 20, ...(entity && { entity }), ...(action && { action }), ...(search && { q: search }) }, signal)
  );

  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const { blob, fileName, truncated } = await downloadAuditCsv({ ...(entity && { entity }), ...(action && { action }), ...(search && { q: search }) });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      if (truncated) toast.info("The file holds the newest 10,000 lines. Narrow the filters to get the rest.");
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setExporting(false);
    }
  };

  const applySearch = (event) => {
    event.preventDefault();
    setSearch(draft.trim());
    setPage(1);
  };

  const clearFilters = () => {
    setEntity("");
    setAction("");
    setDraft("");
    setSearch("");
    setPage(1);
  };

  const change = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  return (
    <div>
      <form className="audit-filters" role="search" onSubmit={applySearch}>
        <Input
          className="audit-filters__search"
          label="Search by name"
          name="auditSearch"
          type="search"
          placeholder="For example a destination or an email"
          autoComplete="off"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Select label="Show" options={ENTITIES} value={entity} onChange={change(setEntity)} />
        <Select label="Action" options={ACTIONS} value={action} onChange={change(setAction)} />
        <Button type="submit" variant="secondary">
          Search
        </Button>
        {(search || entity || action) && (
          <Button variant="ghost" onClick={clearFilters}>
            Clear
          </Button>
        )}
        <Button variant="outline" leftIcon={<FiDownload />} loading={exporting} onClick={handleExport}>
          Export as CSV
        </Button>
      </form>

      {error && !data ? (
        <ErrorState title="Could not load the change history" message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <SkeletonLoader variant="list" rows={6} />
      ) : data.items.length === 0 ? (
        <p className="health__note">Nothing has been recorded for this filter yet.</p>
      ) : (
        <>
          <ul className="audit-list" aria-label="Change history">
            {data.items.map((item) => (
              <Line key={item.id} item={item} />
            ))}
          </ul>
          <Pagination
            currentPage={data.meta.page}
            totalItems={data.meta.total}
            pageSize={data.meta.limit}
            itemLabel="changes"
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
