import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import PageHeader from "../../components/common/PageHeader";
import ErrorState from "../../components/common/ErrorState";
import SkeletonLoader from "../../components/common/SkeletonLoader";
import DataQualityPanel from "../../components/admin/DataQualityPanel";
import FestivalsTable from "../../components/admin/FestivalsTable";
import ParkFeesTable from "../../components/admin/ParkFeesTable";
import RiskProfilesTable from "../../components/admin/RiskProfilesTable";
import RouteLegsTable from "../../components/admin/RouteLegsTable";
import useServerQuery from "../../hooks/useServerQuery";
import usePageTitle from "../../hooks/usePageTitle";
import { ADMIN_PATHS } from "../../data/adminNavigation";
import { fetchAdminFestivals, fetchDataQuality, fetchProtectedAreas, fetchRiskProfiles, fetchRouteLegs } from "../../services/adminApi";

const TABS = [
  { id: "parks", label: "Park fees" },
  { id: "legs", label: "Route legs" },
  { id: "risks", label: "Risk profiles" },
  { id: "festivals", label: "Festivals" },
  { id: "quality", label: "Data quality" },
];

const replaceById = (list, saved) => list.map((item) => (item.id === saved.id ? saved : item));

/**
 * Admin page: the planner's reference data (park entry fees and travel legs).
 * Every record says where it came from; "verified" needs a named source.
 */
export default function ManageDataSources() {
  usePageTitle("Data sources");

  // "?tab=festivals" (from the overview's "Needs attention") opens that tab.
  const [searchParams] = useSearchParams();
  const requested = searchParams.get("tab");
  const [tab, setTab] = useState(TABS.some((item) => item.id === requested) ? requested : "parks");
  // Edits made on this page, applied over what the server last returned.
  const [parkEdits, setParkEdits] = useState({});
  const [riskEdits, setRiskEdits] = useState({});
  const [festivalEdits, setFestivalEdits] = useState({ saved: {}, added: [] });
  const [legEdits, setLegEdits] = useState({ saved: {}, added: [], removed: [] });

  const parks = useServerQuery("parks", fetchProtectedAreas);
  const legs = useServerQuery("legs", fetchRouteLegs);
  const risks = useServerQuery("risks", fetchRiskProfiles);
  const festivals = useServerQuery("festivals", fetchAdminFestivals);
  const quality = useServerQuery(`quality|${Object.keys(parkEdits).length}|${Object.keys(riskEdits).length}|${legEdits.added.length}|${legEdits.removed.length}`, fetchDataQuality);

  const parkRows = (parks.data || []).map((area) => parkEdits[area.id] || area);
  const riskRows = (risks.data || []).map((item) => riskEdits[item.id] || item);
  const festivalRows = [...festivalEdits.added, ...(festivals.data || []).map((item) => festivalEdits.saved[item.id] || item)];
  const legRows = [
    ...legEdits.added,
    ...(legs.data || [])
      .filter((leg) => !legEdits.removed.includes(leg.id))
      .map((leg) => legEdits.saved[leg.id] || leg),
  ];

  const body = () => {
    if (tab === "quality") {
      if (quality.error && !quality.data) return <ErrorState title="Could not load the report" message={quality.error.message} onRetry={quality.reload} />;
      if (!quality.data) return <SkeletonLoader variant="list" rows={5} />;
      return <DataQualityPanel report={quality.data} />;
    }

    const source = { parks, legs, risks, festivals }[tab];
    if (source.error && !source.data) return <ErrorState title="Could not load this data" message={source.error.message} onRetry={source.reload} />;
    if (!source.data) return <SkeletonLoader variant="table" rows={6} columns={5} />;

    if (tab === "festivals") {
      return (
        <FestivalsTable
          festivals={festivalRows}
          onChanged={(saved) =>
            setFestivalEdits((current) =>
              festivals.data?.some((item) => item.id === saved.id) || current.added.some((item) => item.id === saved.id)
                ? { saved: { ...current.saved, [saved.id]: saved }, added: replaceById(current.added, saved) }
                : { ...current, added: [saved, ...current.added] }
            )
          }
        />
      );
    }

    if (tab === "risks") {
      return <RiskProfilesTable profiles={riskRows} onChanged={(saved) => setRiskEdits((current) => ({ ...current, [saved.id]: saved }))} />;
    }

    return tab === "parks" ? (
      <ParkFeesTable areas={parkRows} onChanged={(saved) => setParkEdits((current) => ({ ...current, [saved.id]: saved }))} />
    ) : (
      <RouteLegsTable
        legs={legRows}
        onSaved={(saved) =>
          setLegEdits((current) =>
            legs.data?.some((leg) => leg.id === saved.id) || current.added.some((leg) => leg.id === saved.id)
              ? {
                  ...current,
                  saved: { ...current.saved, [saved.id]: saved },
                  added: replaceById(current.added, saved),
                }
              : { ...current, added: [saved, ...current.added] }
          )
        }
        onRemoved={(id) =>
          setLegEdits((current) => ({ ...current, removed: [...current.removed, id], added: current.added.filter((leg) => leg.id !== id) }))
        }
      />
    );
  };

  return (
    <>
      <PageHeader
        title="Data sources"
        subtitle="Park entry fees, travel legs, risk profiles and festival dates, and how far each has been checked."
        breadcrumbs={[{ label: "Admin", to: ADMIN_PATHS.home }, { label: "Data sources" }]}
      />

      <div className="filter-tabs" role="tablist" aria-label="Reference data">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`data-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls="data-panel"
            className={`filter-tab${tab === item.id ? " is-active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div id="data-panel" role="tabpanel" aria-labelledby={`data-tab-${tab}`}>
        {body()}
      </div>
    </>
  );
}
