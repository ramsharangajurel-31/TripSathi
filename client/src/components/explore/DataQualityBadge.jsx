import { FiCheckCircle, FiInfo } from "react-icons/fi";

import Badge from "../ui/Badge";

/**
 * Says whether a record's details have been checked against a real source.
 * "Estimated" is the honest default: costs, times and altitudes in the catalog
 * are approximate until someone verifies them.
 *
 * Props
 *  status  "verified" | "estimated"
 *  source  the data source's name, shown as a tooltip
 */
export default function DataQualityBadge({ status, source }) {
  const verified = status === "verified";

  return (
    <Badge
      variant={verified ? "success" : "warning"}
      icon={verified ? <FiCheckCircle aria-hidden="true" /> : <FiInfo aria-hidden="true" />}
      title={source ? `Source: ${source}` : undefined}
    >
      {verified ? "Verified details" : "Estimated details"}
    </Badge>
  );
}
