import { FiCompass } from "react-icons/fi";
import EmptyState from "../components/common/EmptyState";
import usePageTitle from "../hooks/usePageTitle";
import useT from "../hooks/useT";

/**
 * 404 page. Rendered inside MainLayout for any unknown URL.
 */
export default function NotFound() {
  const { t } = useT();
  usePageTitle(t("Page not found"));

  return (
    <div className="container section">
      <EmptyState
        icon={<FiCompass />}
        title={t("Page not found")}
        headingLevel="h1"
        message={t("The page you are looking for doesn't exist or may have been moved. Check the address or head back to the home page.")}
        actionLabel="Back to home"
        actionTo="/"
      />
    </div>
  );
}