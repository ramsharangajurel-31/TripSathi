import PageHeader from "../components/common/PageHeader";
import AccountSummary from "../components/dashboard/AccountSummary";
import ChangePasswordForm from "../components/dashboard/ChangePasswordForm";
import AccountData from "../components/dashboard/AccountData";
import AssistantPersonalization from "../components/dashboard/AssistantPersonalization";
import TravelPreferences from "../components/dashboard/TravelPreferences";
import ProfileForm from "../components/dashboard/ProfileForm";
import useAuth from "../hooks/useAuth";
import usePageTitle from "../hooks/usePageTitle";
import { DASHBOARD_PATHS } from "../data/dashboardData";
import useT from "../hooks/useT";

/** Profile page: account summary, personal information and password. */
export default function Profile() {
  const { t } = useT();
  usePageTitle(t("Profile"));

  const { user } = useAuth();

  return (
    <>
      <PageHeader
        title={t("Profile")}
        subtitle={t("Manage your personal details and password.")}
        breadcrumbs={[
          { label: "Dashboard", to: DASHBOARD_PATHS.home },
          { label: "Profile" },
        ]}
      />

      <div className="profile-layout">
        <AccountSummary user={user} />

        <div className="profile-layout__main">
          <ProfileForm user={user} />
          <TravelPreferences />
          <AssistantPersonalization />
          <ChangePasswordForm />
          <AccountData isAdmin={user?.role === "admin"} />
        </div>
      </div>
    </>
  );
}