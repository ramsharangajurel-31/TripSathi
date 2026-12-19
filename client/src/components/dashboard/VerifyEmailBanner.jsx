import { useState } from "react";
import { FiMail } from "react-icons/fi";
import { toast } from "react-toastify";

import Button from "../ui/Button";
import useAuth from "../../hooks/useAuth";
import { toApiError } from "../../services/api";
import { resendVerificationRequest } from "../../services/authApi";

/** Shown on the dashboard until the account's email is confirmed. */
export default function VerifyEmailBanner() {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);

  if (!user || user.emailVerifiedAt) return null;

  const resend = async () => {
    setSending(true);
    try {
      const { sent } = await resendVerificationRequest();
      if (sent) toast.success("Confirmation email sent. Check your inbox.");
      else toast.info("A link was sent a moment ago. Please check your inbox.");
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="verify-banner" role="status">
      <FiMail size={18} aria-hidden="true" />
      <p>
        Confirm your email <strong>{user.email}</strong> so you can reset your password if you ever forget it.
      </p>
      <Button size="sm" variant="secondary" onClick={resend} loading={sending}>
        Send link
      </Button>
    </div>
  );
}
