import { Suspense, lazy } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FiGrid, FiMap, FiSearch, FiX } from "react-icons/fi";

import EmptyState from "../components/common/EmptyState";
import ErrorState from "../components/common/ErrorState";
import SkeletonLoader from "../components/common/SkeletonLoader";
import ExploreCard from "../components/explore/ExploreCard";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Pagination from "../components/ui/Pagination";
import Select from "../components/ui/Select";
import { INTERESTS } from "../data/destinations";
import useDestinations from "../hooks/useDestinations";
import useSeo from "../hooks/useSeo";
import useServerQuery from "../hooks/useServerQuery";
import { fetchDestinationFacets, fetchDestinationPage, fetchDestinationsForMap } from "../services/catalogApi";
import useT from "../hooks/useT";

// The map library is large: load it only when the map view is opened.
const ResultsMap = lazy(() => import("../components/explore/ResultsMap"));

const PAGE_SIZE = 12;

const SORTS = [
  { value: "", label: "Popular first" },
  { value: "name", label: "Name A to Z" },
  { value: "-rating", label: "Highest rated" },
  { value: "recommendedDays", label: "Shortest stay first" },
  { value: "-recommendedDays", label: "Longest stay first" },
];

const withCount = (item) => ({ value: item.name, label: `${item.name} (${item.count})` });

/**
 * "Explore Nepal": browse every destination. The filters live in the page
 * address (?province=...&district=...), so a filtered list can be shared,
 * bookmarked and reached from the home page.
 */
export default function Destinations() {
  const { t } = useT();
  // Names offered while typing in the search box (the browser filters them).
  const { destinations: everyDestination } = useDestinations();
  const suggestions = everyDestination.map((item) => item.name);

  useSeo({
    title: "Explore Nepal",
    description:
      "Browse destinations and attractions in all seven provinces of Nepal. Filter by province, district and trip type, see them on a map and plan a trip.",
  });
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const read = (key) => params.get(key) || "";

  const filters = {
    q: read("q"),
    province: read("province"),
    district: read("district"),
    category: read("category"),
    interest: read("interest"),
    sort: read("sort"),
  };
  const page = Math.max(1, Number(read("page")) || 1);
  const anyFilter = Object.values(filters).some(Boolean);
  const mapView = read("view") === "map";

  const update = (changes, { replace = false } = {}) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    if (!("page" in changes)) next.delete("page");
    setParams(next, { replace });
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    // A district belongs to one province, so changing the province clears it.
    update(name === "province" ? { province: value, district: "" } : { [name]: value }, { replace: name === "q" });
  };

  // Clearing the filters keeps the chosen view (list or map).
  const clearFilters = () => setParams(mapView ? new URLSearchParams({ view: "map" }) : new URLSearchParams());

  const facets = useServerQuery("destination-facets", fetchDestinationFacets).data;

  const provinceOptions = [
    { value: "", label: "All provinces" },
    ...(facets?.provinces ?? []).map(withCount),
  ];

  const districtSource = facets
    ? filters.province
      ? facets.provinces.find((item) => item.name === filters.province)?.districts ?? []
      : facets.provinces.flatMap((item) => item.districts)
    : [];
  const districtOptions = [
    { value: "", label: "All districts" },
    ...[...districtSource].sort((a, b) => a.name.localeCompare(b.name)).map(withCount),
  ];

  const categoryOptions = [{ value: "", label: "All categories" }, ...(facets?.categories ?? []).map(withCount)];
  const interestOptions = [{ value: "", label: "Any interest" }, ...INTERESTS.map((item) => ({ value: item.id, label: item.label }))];

  // The server accepts a search of 2 to 50 letters.
  const search = filters.q.trim().length >= 2 ? filters.q.trim() : "";
  const request = { ...filters, q: search, page, limit: PAGE_SIZE };

  const { data, loading, error, reload } = useServerQuery(
    JSON.stringify(request),
    (signal) => fetchDestinationPage(request, signal),
    { delay: 250, enabled: !mapView }
  );

  // The map shows every match, not one page, and only those with a saved location.
  const mapFilters = { ...filters, q: search };
  const mapQuery = useServerQuery(
    `map:${JSON.stringify(mapFilters)}`,
    (signal) => fetchDestinationsForMap(mapFilters, signal),
    { delay: 250, enabled: mapView }
  );
  const mapPlaces = (mapQuery.data ?? [])
    .filter((item) => item.point)
    .map((item) => ({
      slug: item.slug,
      name: item.name,
      province: item.province,
      district: item.district,
      tagline: item.tagline,
      latitude: item.point.latitude,
      longitude: item.point.longitude,
    }));

  const shown = mapView ? mapQuery : { data, loading, error, reload };
  const total = mapView ? mapQuery.data?.length : data?.total;

  return (
    <>
      <section className="explore-hero">
        <div className="container">
          <h1 className="explore-hero__title">{t("Explore Nepal")}</h1>
          <p className="explore-hero__text">{t("Mountains, lakes, parks, temples and villages across all seven provinces. Filter by place or by what you like, then plan a trip from any of them.")}</p>
        </div>
      </section>

      <section className="section explore" aria-label={t("Destinations")}>
        <div className="container">
          <form className="explore-filters" role="search" onSubmit={(event) => event.preventDefault()}>
            <div className="explore-filters__search">
              <Input
                label={t("Search")}
                name="q"
                type="search"
                placeholder={t("A place, district or province")}
                maxLength={50}
                autoComplete="off"
                list="destination-suggestions"
                value={filters.q}
                onChange={handleChange}
                leftIcon={<FiSearch />}
              />
              <datalist id="destination-suggestions">
                {suggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
            <Select label={t("Province")} name="province" options={provinceOptions} value={filters.province} onChange={handleChange} />
            <Select
              label={t("District")}
              name="district"
              options={districtOptions}
              value={filters.district}
              onChange={handleChange}
              disabled={!facets}
            />
            <Select label={t("Category")} name="category" options={categoryOptions} value={filters.category} onChange={handleChange} />
            <Select label={t("Interest")} name="interest" options={interestOptions} value={filters.interest} onChange={handleChange} />
            <Select label={t("Sort by")} name="sort" options={SORTS} value={filters.sort} onChange={handleChange} />
          </form>

          <div className="explore-toolbar">
            <p className="explore-toolbar__count" aria-live="polite">
              {total !== undefined ? `${total} ${total === 1 ? "destination" : "destinations"}` : "Loading destinations..."}
            </p>
            <div className="explore-toolbar__actions">
              {anyFilter && (
                <Button variant="ghost" size="sm" leftIcon={<FiX />} onClick={clearFilters}>{t("Clear filters")}</Button>
              )}
              <div className="view-toggle" role="group" aria-label={t("View")}>
                <button
                  type="button"
                  className={`view-toggle__btn${mapView ? "" : " is-active"}`}
                  aria-pressed={!mapView}
                  onClick={() => update({ view: "" }, { replace: true })}
                >
                  <FiGrid aria-hidden="true" />{t("List")}</button>
                <button
                  type="button"
                  className={`view-toggle__btn${mapView ? " is-active" : ""}`}
                  aria-pressed={mapView}
                  onClick={() => update({ view: "map" }, { replace: true })}
                >
                  <FiMap aria-hidden="true" />{t("Map")}</button>
              </div>
            </div>
          </div>

          {mapView && mapQuery.error && !mapQuery.data && (
            <ErrorState title={t("Could not load the map")} message={mapQuery.error.message} onRetry={mapQuery.reload} />
          )}

          {mapView && !mapQuery.data && !mapQuery.error && (
            <div className="trip-map trip-map--results trip-map--loading" role="status">{t("Loading map...")}</div>
          )}

          {mapView && mapQuery.data && (
            <>
              <Suspense fallback={<div className="trip-map trip-map--results trip-map--loading" role="status">{t("Loading map...")}</div>}>
                <ResultsMap
                  places={mapPlaces}
                  activeProvince={filters.province}
                  onProvince={(name) => update({ province: name === filters.province ? "" : name, district: "" })}
                  onOpen={(slug) => navigate(`/destinations/${slug}`)}
                />
              </Suspense>
              <p className="estimate-note">
                {mapPlaces.length === mapQuery.data.length
                  ? "Every destination here is on the map."
                  : `${mapPlaces.length} of ${mapQuery.data.length} destinations are on the map. The others have no saved location yet, so they appear in the list view only.`}
              </p>
            </>
          )}

          {!mapView && shown.error && !shown.data && (
            <ErrorState title={t("Could not load destinations")} message={shown.error.message} onRetry={shown.reload} />
          )}

          {!mapView && !shown.data && !shown.error && <SkeletonLoader variant="card" count={6} />}

          {!mapView && data && data.items.length === 0 && (
            <EmptyState
              icon={<FiSearch />}
              title={t("No destinations match")}
              message={t("Try a different word, or remove a filter.")}
              actionLabel="Clear filters"
              onAction={clearFilters}
            />
          )}

          {!mapView && data && data.items.length > 0 && (
            <>
              <ul className="destination-grid explore-grid" aria-busy={loading}>
                {data.items.map((destination) => (
                  <li key={destination.id}>
                    <ExploreCard destination={destination} />
                  </li>
                ))}
              </ul>

              <Pagination
                currentPage={page}
                totalItems={data.total}
                pageSize={PAGE_SIZE}
                onPageChange={(next) => {
                  update({ page: String(next) });
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                itemLabel="destinations"
              />
            </>
          )}

          <p className="estimate-note">{t("Costs, altitudes and travel times are estimates until marked verified. Check current prices and road conditions before you travel.")}</p>
        </div>
      </section>
    </>
  );
}
