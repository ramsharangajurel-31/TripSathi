import { useState } from "react";
import { Link } from "react-router-dom";
import { FiAlertCircle, FiCheckCircle, FiMail } from "react-icons/fi";

import AuthShell from "../components/common/AuthShell";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import usePageTitle from "../hooks/usePageTitle";
import { toApiError } from "../services/api";
import { forgotPasswordRequest } from "../services/authApi";
import { validateEmail } from "../utils/validation";

/** Asks for the account email and sends a reset link (always the same answer). */
export default function ForgotPassword() {
  usePageTitle("Forgot password");

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    const problem = validateEmail(email);
    setError(problem);
    if (problem) return;

    setSubmitting(true);
    try {
      await forgotPasswordRequest(email.trim().toLowerCase());
      setSent(true);
    } catch (failure) {
      setError(toApiError(failure).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we will send you a link to choose a new one."
      footer={
        <>
          Remembered it? <Link to="/login">Log in</Link>
        </>
      }
    >
      {sent ? (
        <div className="alert alert--success auth__alert" role="status">
          <FiCheckCircle className="alert__icon" size={18} aria-hidden="true" />
          <span>
            If there is an account with that email, a reset link is on its way. The link works for 30 minutes.
            Check your spam folder too.
          </span>
        </div>
      ) : (
        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="alert alert--danger auth__alert" role="alert">
              <FiAlertCircle className="alert__icon" size={18} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          <Input
            label="Email"
            name="email"
            type="email"
            required
            leftIcon={<FiMail size={18} />}
            placeholder="you@example.com"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError("");
            }}
          />
          <Button type="submit" size="lg" block loading={submitting}>
            {submitting ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
