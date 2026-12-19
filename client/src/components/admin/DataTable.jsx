import { useState } from "react";
import { FiArrowDown, FiArrowUp, FiDownload, FiSearch } from "react-icons/fi";

import EmptyState from "../common/EmptyState";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Pagination from "../ui/Pagination";
import Select from "../ui/Select";
import classNames from "../../utils/classNames";
import { downloadCsv } from "../../utils/csv";

function compareValues(a, b) {
  const isEmpty = (value) => value === null || value === undefined || value === "";

  if (isEmpty(a) && isEmpty(b)) return 0;
  if (isEmpty(a)) return -1;
  if (isEmpty(b)) return 1;
  if (typeof a === "number" && typeof b === "number") return a - b;

  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Reusable data table with search, filters, sorting and pagination.
 *
 * Props
 *  caption           accessible name of the table
 *  columns           [{ key, label, render?(row), sortable?, sortValue?(row),
 *                       rowHeader?, hideLabel?, className? }]
 *                      render      custom cell content (default: row[key])
 *                      sortable    header becomes a sort button
 *                      sortValue   value used for sorting (default: row[key])
 *                      rowHeader   marks the column that names the row
 *                                  (rendered as a row header, for screen readers)
 *                      hideLabel   no label on the phone card layout (actions)
 *  rows              array of row objects
 *  getRowId          function(row) -> unique key (default: row.id)
 *  getSearchText     function(row) -> text the search box matches against
 *  searchLabel, searchPlaceholder
 *  filters           [{ id, label, options: [{ value, label }], match(row, value) }]
 *  initialSort       { key, direction: "asc" | "desc" }
 *  initialFilters    { [filterId]: value } to start with (for example from the address)
 *  bulkActions       [{ id, label, onRun(rows) }]: adds a checkbox to every row. onRun gets the
 *                    selected rows and may return a promise; the selection clears afterwards
 *  exportFile        file name (no extension): adds an "Export CSV" button
 *  exportColumns     [{ label, value(row) }] the CSV columns; the file holds every
 *                    row that matches the search and filters, not only this page
 *  pageSize          rows per page (default 8)
 *  itemLabel         plural noun for the pagination summary
 *  emptyState        EmptyState props shown when `rows` is empty
 *
 * On phones (≤ 640px) the header row is hidden, every row becomes a stacked
 * card with labelled values, and a "Sort by" drop-down replaces the header
 * buttons.
 */
export default function DataTable({
  caption,
  columns,
  rows,
  getRowId = (row) => row.id,
  getSearchText,
  searchLabel = "Search",
  searchPlaceholder = "Search",
  filters = [],
  initialSort = null,
  initialFilters = {},
  exportFile,
  exportColumns,
  bulkActions,
  pageSize = 8,
  itemLabel = "items",
  emptyState = { title: "Nothing here yet" },
}) {
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState(initialFilters);
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  if (rows.length === 0) return <EmptyState {...emptyState} />;

  // ---------- Filter, sort, page ----------
  const text = query.trim().toLowerCase();

  const filtered = rows.filter((row) => {
    if (text && !(getSearchText ? getSearchText(row) : "").toLowerCase().includes(text)) {
      return false;
    }
    return filters.every((filter) => {
      const value = filterValues[filter.id];
      return !value || filter.match(row, value);
    });
  });

  const sortColumn = sort ? columns.find((column) => column.key === sort.key) : null;
  const sorted = sortColumn
    ? [...filtered].sort((a, b) => {
        const getValue = sortColumn.sortValue || ((row) => row[sortColumn.key]);
        return compareValues(getValue(a), getValue(b)) * (sort.direction === "asc" ? 1 : -1);
      })
    : filtered;

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visible = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const selectedRows = bulkActions ? rows.filter((row) => selected.has(getRowId(row))) : [];
  const allShownSelected = sorted.length > 0 && sorted.every((row) => selected.has(getRowId(row)));

  const toggleRow = (row) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(getRowId(row))) next.delete(getRowId(row));
      else next.add(getRowId(row));
      return next;
    });

  // "Select all" picks every row that matches the search and filters, on every page.
  const toggleAll = () =>
    setSelected((previous) => {
      const next = new Set(previous);
      sorted.forEach((row) => (allShownSelected ? next.delete(getRowId(row)) : next.add(getRowId(row))));
      return next;
    });

  const runBulk = async (action) => {
    setBulkBusy(true);
    try {
      await action.onRun(selectedRows);
      setSelected(new Set());
    } finally {
      setBulkBusy(false);
    }
  };

  const hasActiveFilters = Boolean(text) || Object.values(filterValues).some(Boolean);

  // ---------- Actions ----------
  const handleSort = (key) => {
    setSort((previous) =>
      previous && previous.key === key
        ? { key, direction: previous.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" }
    );
    setPage(1);
  };

  const handleMobileSort = (event) => {
    const [key, direction] = event.target.value.split(":");
    setSort({ key, direction });
    setPage(1);
  };

  const clearFilters = () => {
    setQuery("");
    setFilterValues({});
    setPage(1);
  };

  const sortOptions = columns
    .filter((column) => column.sortable)
    .flatMap((column) => [
      { value: `${column.key}:asc`, label: `${column.label} (ascending)` },
      { value: `${column.key}:desc`, label: `${column.label} (descending)` },
    ]);

  const getAriaSort = (column) => {
    if (!column.sortable) return undefined;
    if (!sort || sort.key !== column.key) return "none";
    return sort.direction === "asc" ? "ascending" : "descending";
  };

  return (
    <div className="datatable">
      <div className="datatable__toolbar">
        <Input
          className="datatable__search"
          label={searchLabel}
          name="tableSearch"
          type="search"
          leftIcon={<FiSearch size={18} />}
          placeholder={searchPlaceholder}
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />

        {filters.map((filter) => (
          <Select
            key={filter.id}
            className="datatable__filter"
            label={filter.label}
            name={`filter-${filter.id}`}
            options={[{ value: "", label: "All" }, ...filter.options]}
            value={filterValues[filter.id] || ""}
            onChange={(event) => {
              setFilterValues((previous) => ({ ...previous, [filter.id]: event.target.value }));
              setPage(1);
            }}
          />
        ))}

        {sortOptions.length > 0 && (
          <Select
            className="datatable__sort-select"
            label="Sort by"
            name="tableSort"
            placeholder="Default order"
            options={sortOptions}
            value={sort ? `${sort.key}:${sort.direction}` : ""}
            onChange={handleMobileSort}
          />
        )}

        {hasActiveFilters && (
          <Button variant="ghost" onClick={clearFilters}>
            Clear
          </Button>
        )}

        {exportFile && exportColumns && (
          <Button
            variant="secondary"
            leftIcon={<FiDownload />}
            onClick={() => downloadCsv(exportFile, sorted, exportColumns)}
            disabled={sorted.length === 0}
          >
            Export CSV
          </Button>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {sorted.length} {itemLabel} shown
      </p>

      {bulkActions && selectedRows.length > 0 && (
        <div className="datatable__bulk" role="region" aria-label="Actions for the selected rows">
          <strong>{selectedRows.length} selected</strong>
          {bulkActions.map((action) => (
            <Button key={action.id} size="sm" variant="secondary" disabled={bulkBusy} loading={bulkBusy} onClick={() => runBulk(action)}>
              {action.label}
            </Button>
          ))}
          <Button size="sm" variant="ghost" disabled={bulkBusy} onClick={() => setSelected(new Set())}>
            Clear selection
          </Button>
        </div>
      )}

      {sorted.length === 0 ? (
        <EmptyState
          icon={<FiSearch />}
          title="No results"
          message="Nothing matches your search or filters."
          actionLabel="Clear search and filters"
          onAction={clearFilters}
        />
      ) : (
        <>
          <div className="table-wrapper">
            <table className="table">
              <caption className="sr-only">{caption}</caption>
              <thead>
                <tr>
                  {bulkActions && (
                    <th scope="col" className="datatable__check">
                      <input
                        type="checkbox"
                        checked={allShownSelected}
                        onChange={toggleAll}
                        aria-label={`Select all ${sorted.length} ${itemLabel} that match`}
                      />
                    </th>
                  )}
                  {columns.map((column) => {
                    const isSorted = sort && sort.key === column.key;

                    return (
                      <th key={column.key} scope="col" aria-sort={getAriaSort(column)}>
                        {column.sortable ? (
                          <button
                            type="button"
                            className={classNames("datatable__sort", isSorted && "is-sorted")}
                            onClick={() => handleSort(column.key)}
                          >
                            {column.label}
                            <span className="datatable__sort-icon" aria-hidden="true">
                              {isSorted && sort.direction === "desc" ? (
                                <FiArrowDown size={14} />
                              ) : (
                                <FiArrowUp size={14} />
                              )}
                            </span>
                          </button>
                        ) : column.hideLabel ? (
                          <span className="sr-only">{column.label}</span>
                        ) : (
                          column.label
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {visible.map((row) => (
                  <tr key={getRowId(row)}>
                    {bulkActions && (
                      <td className="datatable__check" data-label="">
                        <input
                          type="checkbox"
                          checked={selected.has(getRowId(row))}
                          onChange={() => toggleRow(row)}
                          aria-label={`Select ${getSearchText ? getSearchText(row).split(" ")[0] : "row"}`}
                        />
                      </td>
                    )}
                    {columns.map((column) => {
                      const content = column.render ? column.render(row) : row[column.key];
                      const label = column.hideLabel ? "" : column.label;

                      return column.rowHeader ? (
                        <th
                          key={column.key}
                          scope="row"
                          className={classNames("datatable__rowhead", column.className)}
                        >
                          {content}
                        </th>
                      ) : (
                        <td key={column.key} data-label={label} className={column.className}>
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={safePage}
            totalItems={sorted.length}
            pageSize={pageSize}
            onPageChange={setPage}
            itemLabel={itemLabel}
          />
        </>
      )}
    </div>
  );
}