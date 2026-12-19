import { useState } from "react";
import { FiMail } from "react-icons/fi";
import { toast } from "react-toastify";

import Button from "../ui/Button";
import useAuth from "../../hooks/useAuth";
import { toApiError } from "../../services/api";
import { resendVerificationRequest } from "../../services/authApi";
import useT from "../../hooks/useT";

/** Shown on the dashboard until the account's email is confirmed. */
export default function VerifyEmailBanner() {
  const { t } = useT();
  const { user } = useAuth();
  const [sending, setSending] = useState(false);

  if (!user || user.emailVerifiedAt) return null;

  const resend = async () => {
    setSending(true);
    try {
      const { sent } = await resendVerificationRequest();
      if (sent) toast.success(t("Confirmation email sent. Check your inbox."));
      else toast.info(t("A link was sent a moment ago. Please check your inbox."));
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="verify-banner" role="status">
      <FiMail size={18} aria-hidden="true" />
      <p>{t("Confirm your email")}{" "}<strong>{user.email}</strong>{" "}{t("so you can reset your password if you ever forget it.")}</p>
      <Button size="sm" variant="secondary" onClick={resend} loading={sending}>{t("Send link")}</Button>
    </div>
  );
}
