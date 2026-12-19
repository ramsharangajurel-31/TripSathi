import PageHeader from "../../components/common/PageHeader";
import AuditLogTable from "../../components/admin/AuditLogTable";
import usePageTitle from "../../hooks/usePageTitle";
import { ADMIN_PATHS } from "../../data/adminNavigation";

/** Admin page: who changed what, and when (read only). */
export default function AuditLog() {
  usePageTitle("Change history");

  return (
    <>
      <PageHeader
        title="Change history"
        subtitle="Every edit made by an administrator, newest first. Passwords and tokens are never recorded."
        breadcrumbs={[{ label: "Admin", to: ADMIN_PATHS.home }, { label: "Change history" }]}
      />
      <AuditLogTable />
    </>
  );
}
