import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FiAlertCircle, FiCheckCircle } from "react-icons/fi";

import AuthShell from "../components/common/AuthShell";
import useAuth from "../hooks/useAuth";
import usePageTitle from "../hooks/usePageTitle";
import { toApiError } from "../services/api";
import { verifyEmailRequest } from "../services/authApi";
import useT from "../hooks/useT";

/** Opened from the emailed link: /verify-email?token=... */
export default function VerifyEmail() {
  const { t } = useT();
  usePageTitle(t("Confirm email"));

  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const { isAuthenticated, refreshUser } = useAuth();

  const [state, setState] = useState(token ? { status: "working" } : { status: "error", message: "This link is not complete." });

  useEffect(() => {
    if (!token) return undefined;
    let active = true;

    verifyEmailRequest(token)
      .then(() => {
        if (!active) return;
        setState({ status: "done" });
        refreshUser();
      })
      .catch((failure) => {
        if (active) setState({ status: "error", message: toApiError(failure).message });
      });

    return () => {
      active = false;
    };
  }, [token, refreshUser]);

  return (
    <AuthShell
      title={t("Confirm your email")}
      subtitle={t("One moment while we check your link.")}
      footer={<Link to={isAuthenticated ? "/dashboard" : "/login"}>{isAuthenticated ? t("Go to dashboard") : t("Log in")}</Link>}
    >
      {state.status === "working" && <p role="status">{t("Checking...")}</p>}
      {state.status === "done" && (
        <div className="alert alert--success auth__alert" role="status">
          <FiCheckCircle className="alert__icon" size={18} aria-hidden="true" />
          <span>{t("Your email is confirmed. Thank you!")}</span>
        </div>
      )}
      {state.status === "error" && (
        <div className="alert alert--danger auth__alert" role="alert">
          <FiAlertCircle className="alert__icon" size={18} aria-hidden="true" />
          <span>
            {state.message}{" "}
            {isAuthenticated ? t("You can ask for a new link from your dashboard.") : t("Log in to ask for a new link.")}
          </span>
        </div>
      )}
    </AuthShell>
  );
}
