import { useMemo } from "react";
import { FiActivity, FiFlag, FiMap, FiMapPin, FiUsers } from "react-icons/fi";

import SystemStatusCard from "../../components/admin/SystemStatusCard";
import PageHeader from "../../components/common/PageHeader";
import ErrorState from "../../components/common/ErrorState";
import SkeletonLoader from "../../components/common/SkeletonLoader";
import AdminChart from "../../components/admin/AdminChart";
import AdminHero from "../../components/admin/AdminHero";
import CatalogHealth from "../../components/admin/CatalogHealth";
import AdminStats from "../../components/admin/AdminStats";
import RecentActivity from "../../components/admin/RecentActivity";
import RecentUsers from "../../components/admin/RecentUsers";
import useAuth from "../../hooks/useAuth";
import useServerQuery from "../../hooks/useServerQuery";
import usePageTitle from "../../hooks/usePageTitle";
import { fetchOverview } from "../../services/adminApi";
import { ADMIN_PATHS } from "../../data/adminNavigation";
import { INTERESTS } from "../../data/destinations";

const INTEREST_LABELS = Object.fromEntries(INTERESTS.map((interest) => [interest.id, interest.label]));
const LEVEL_LABELS = { budget: "Budget", standard: "Standard", premium: "Premium" };

const monthFormatter = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const monthLabel = (month) => monthFormatter.format(new Date(`${month}-01T00:00:00Z`));

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// "12 hidden" for a catalog list, or nothing when everything is visible.
const hiddenHint = (group) => (group.inactive > 0 ? `${group.inactive} hidden` : undefined);

/** Admin overview: counts, charts, recent users and recent activity, from the server. */
export default function AdminDashboard() {
  usePageTitle("Admin overview");

  const { user } = useAuth();
  const { data, loading, error, reload } = useServerQuery("admin-overview", (signal) => fetchOverview(signal));

  const charts = useMemo(() => {
    if (!data) return null;

    return {
      tripsPerMonth: data.tripsPerMonth.map((item) => ({ name: monthLabel(item.month), value: item.value })),
      budgetLevels: data.budgetLevels.map((item) => ({ name: LEVEL_LABELS[item.level] || item.level, value: item.value })),
      mostPlanned: data.mostPlanned.map((item) => ({ name: item.name, value: item.value })),
      activityTypes: data.activitiesByType.map((item) => ({
        name: INTEREST_LABELS[item.category] || item.category,
        value: item.value,
      })),
    };
  }, [data]);

  const showLoading = loading && !data;
  const showError = Boolean(error) && !data;

  let stats = [];
  if (data) {
    const { counts } = data;
    stats = [
      {
        id: "users",
        label: "Registered users",
        value: counts.users,
        hint: `${plural(counts.travelers, "traveler", "travelers")}, ${plural(
          counts.administrators,
          "administrator",
          "administrators"
        )}`,
        trend: data.thisMonth?.users > 0 ? `+${data.thisMonth.users} this month` : undefined,
        tone: "blue",
        icon: <FiUsers />,
        to: ADMIN_PATHS.users,
      },
      {
        id: "destinations",
        label: "Destinations",
        value: counts.destinations.total,
        hint: hiddenHint(counts.destinations),
        tone: "teal",
        icon: <FiMapPin />,
        to: ADMIN_PATHS.destinations,
      },
      {
        id: "attractions",
        label: "Attractions",
        value: counts.attractions.total,
        hint: hiddenHint(counts.attractions),
        tone: "amber",
        icon: <FiFlag />,
        to: ADMIN_PATHS.attractions,
      },
      {
        id: "activities",
        label: "Activities",
        value: counts.activities.total,
        hint: hiddenHint(counts.activities),
        tone: "violet",
        icon: <FiActivity />,
        to: ADMIN_PATHS.activities,
      },
      {
        id: "itineraries",
        label: "Itineraries created",
        value: counts.trips,
        trend: data.thisMonth?.trips > 0 ? `+${data.thisMonth.trips} this month` : undefined,
        hint: `${counts.savedTrips} saved`,
        tone: "rose",
        icon: <FiMap />,
      },
    ];
  }

  return (
    <>
      <PageHeader title="Administration overview" subtitle="System statistics, charts and recent activity." />

      {data && (
        <AdminHero
          name={user.fullName.trim().split(/\s+/)[0]}
          summary={`${plural(data.counts.users, "user", "users")}, ${plural(data.counts.trips, "itinerary", "itineraries")} and ${plural(
            data.counts.destinations.total,
            "destination",
            "destinations"
          )} in the catalog.`}
        />
      )}

      {showLoading ? (
        <SkeletonLoader variant="list" rows={5} />
      ) : showError ? (
        <ErrorState title="Could not load the overview" message={error.message} onRetry={reload} />
      ) : (
        <>
          <AdminStats stats={stats} />

          {data.health && (
            <div className="admin-section">
              <CatalogHealth health={data.health} />
            </div>
          )}

          <div className="admin-section">
            <SystemStatusCard />
          </div>

          <div className="admin-grid">
            <AdminChart
              title="Itineraries created"
              description="Per month, over the last six months."
              type="bar"
              data={charts.tripsPerMonth}
              valueLabel="Itineraries"
              emptyMessage="No itineraries have been created in the last six months."
            />
            <AdminChart
              title="Trips by budget level"
              description="How travelers set their budgets."
              type="donut"
              data={charts.budgetLevels}
              valueLabel="Trips"
              emptyMessage="No trips yet."
            />
            <AdminChart
              title="Most planned destinations"
              description="The places that appear in the most itineraries."
              type="horizontal-bar"
              data={charts.mostPlanned}
              valueLabel="Itineraries"
              emptyMessage="No itineraries have been created yet."
            />
            <AdminChart
              title="Activities by type"
              description="The activity catalog, grouped by type."
              type="horizontal-bar"
              data={charts.activityTypes}
              valueLabel="Activities"
              emptyMessage="The activity catalog is empty."
            />
          </div>

          <div className="admin-grid">
            <RecentUsers users={data.recentUsers} />
            <RecentActivity events={data.recentActivity} />
          </div>
        </>
      )}
    </>
  );
}
