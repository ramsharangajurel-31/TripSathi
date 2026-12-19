import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FiAlertCircle, FiCheckCircle, FiLock } from "react-icons/fi";

import AuthShell from "../components/common/AuthShell";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import usePageTitle from "../hooks/usePageTitle";
import { toApiError } from "../services/api";
import { resetPasswordRequest } from "../services/authApi";
import { hasErrors, validateConfirmPassword, validateForm, validatePassword } from "../utils/validation";
import useT from "../hooks/useT";

const RULES = {
  password: (values) => validatePassword(values.password),
  confirmPassword: (values) => validateConfirmPassword(values.password, values.confirmPassword),
};

/** Opened from the emailed link: /reset-password?token=... */
export default function ResetPassword() {
  const { t } = useT();
  usePageTitle(t("Reset password"));

  const [params] = useSearchParams();
  const token = params.get("token") || "";

  const [values, setValues] = useState({ password: "", confirmPassword: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((previous) => ({ ...previous, [name]: value }));
    if (errors[name]) setErrors((previous) => ({ ...previous, [name]: "" }));
    if (formError) setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    const found = validateForm(values, RULES);
    setErrors(found);
    if (hasErrors(found)) return;

    setSubmitting(true);
    try {
      await resetPasswordRequest(token, values.password);
      setDone(true);
    } catch (failure) {
      setFormError(toApiError(failure).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t("Choose a new password")}
      subtitle={t("Use at least 8 characters with a letter and a number.")}
      footer={
        <>
          {t("Back to")} <Link to="/login">{t("Log in")}</Link>
        </>
      }
    >
      {!token ? (
        <div className="alert alert--danger auth__alert" role="alert">
          <FiAlertCircle className="alert__icon" size={18} aria-hidden="true" />
          <span>
            {t("This link is not complete.")} <Link to="/forgot-password">{t("Ask for a new one")}</Link>.
          </span>
        </div>
      ) : done ? (
        <div className="alert alert--success auth__alert" role="status">
          <FiCheckCircle className="alert__icon" size={18} aria-hidden="true" />
          <span>
            {t("Your password has been changed.")} <Link to="/login">{t("Log in")}</Link> {t("with the new password.")}
          </span>
        </div>
      ) : (
        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="alert alert--danger auth__alert" role="alert">
              <FiAlertCircle className="alert__icon" size={18} aria-hidden="true" />
              <span>
                {formError} <Link to="/forgot-password">{t("Ask for a new link")}</Link>.
              </span>
            </div>
          )}
          <Input
            label={t("New password")}
            name="password"
            type="password"
            required
            leftIcon={<FiLock size={18} />}
            autoComplete="new-password"
            value={values.password}
            onChange={handleChange}
            error={errors.password}
          />
          <Input
            label={t("Confirm new password")}
            name="confirmPassword"
            type="password"
            required
            leftIcon={<FiLock size={18} />}
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={handleChange}
            error={errors.confirmPassword}
          />
          <Button type="submit" size="lg" block loading={submitting}>
            {submitting ? "Saving..." : "Change password"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
