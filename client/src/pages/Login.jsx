import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { FiAlertCircle, FiInfo, FiLock, FiMail } from "react-icons/fi";

import AuthShell from "../components/common/AuthShell";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import useAuth from "../hooks/useAuth";
import usePageTitle from "../hooks/usePageTitle";
import {
  hasErrors,
  validateEmail,
  validateForm,
  validateLoginPassword,
} from "../utils/validation";
import useT from "../hooks/useT";

const RULES = {
  email: (values) => validateEmail(values.email),
  password: (values) => validateLoginPassword(values.password),
};

const INITIAL_VALUES = { email: "", password: "" };

/**
 * Login page.
 *
 * On success the user is redirected by <GuestRoute> (see AppRoutes): as soon
 * as the session exists, GuestRoute sends them to the page they originally
 * wanted (including ?query), or to their dashboard. This page therefore does
 * not navigate by itself.
 */
export default function Login() {
  const { t } = useT();
  usePageTitle(t("Log in"));

  const location = useLocation();
  const { login } = useAuth();

  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Set by ProtectedRoute when someone was sent here from a private page.
  const redirected = Boolean(location.state?.from);

  const handleChange = (event) => {
    const { name, type, value, checked } = event.target;
    setValues((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));

    if (errors[name]) setErrors((previous) => ({ ...previous, [name]: "" }));
    if (formError) setFormError("");
  };

  const handleBlur = (event) => {
    const { name } = event.target;
    if (!RULES[name]) return;
    setErrors((previous) => ({ ...previous, [name]: RULES[name](values) }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    // Keep a reference: event.currentTarget is cleared after an await.
    const form = event.currentTarget;

    const formErrors = validateForm(values, RULES);
    setErrors(formErrors);
    setFormError("");

    if (hasErrors(formErrors)) {
      form.elements[Object.keys(formErrors)[0]]?.focus();
      return;
    }

    setSubmitting(true);

    try {
      const result = await login(values.email, values.password);

      if (!result.ok) {
        setFormError(result.error);
        setSubmitting(false);
        return;
      }

      const firstName = result.user.fullName.trim().split(/\s+/)[0];
      toast.success(t("Welcome back, {name}!", { name: firstName }));
      // GuestRoute performs the redirect now that the session exists.
    } catch (error) {
      console.error("TripSathi login error:", error);
      setFormError(t("Something went wrong. Please try again."));
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t("Welcome back")}
      subtitle={t("Log in to see your saved trips and keep planning.")}
      footer={
        <>
          {t("Don't have an account?")} <Link to="/register">{t("Create one")}</Link>
        </>
      }
    >
      {redirected && !formError && (
        <div className="alert alert--info auth__alert" role="status">
          <FiInfo className="alert__icon" size={18} aria-hidden="true" />
          <span>{t("Please log in to continue.")}</span>
        </div>
      )}

      {formError && (
        <div className="alert alert--danger auth__alert" role="alert">
          <FiAlertCircle className="alert__icon" size={18} aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form className="auth__form" onSubmit={handleSubmit} noValidate>
        <Input
          label={t("Email")}
          name="email"
          type="email"
          required
          leftIcon={<FiMail size={18} />}
          placeholder={t("Email address")}
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.email}
        />

        <Input
          label={t("Password")}
          name="password"
          type="password"
          required
          leftIcon={<FiLock size={18} />}
          placeholder={t("Enter your password")}
          autoComplete="current-password"
          value={values.password}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.password}
        />

        <p className="auth__forgot">
          <Link to="/forgot-password">{t("Forgot password?")}</Link>
        </p>

        <Button type="submit" size="lg" block loading={submitting}>
          {submitting ? "Logging in..." : "Log in"}
        </Button>
      </form>
    </AuthShell>
  );
}