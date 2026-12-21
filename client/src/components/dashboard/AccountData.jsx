import { useState } from "react";
import { toast } from "react-toastify";
import { FiAlertCircle, FiDownload, FiLock, FiTrash2 } from "react-icons/fi";

import ConfirmDialog from "../common/ConfirmDialog";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Input from "../ui/Input";
import { toApiError } from "../../services/api";
import { deleteMyAccountRequest, exportMyDataRequest } from "../../services/authApi";
import { resetUserData } from "../../services/userData";
import useT from "../../hooks/useT";

/** Download a copy of your data, or delete the account (password asked again). */
export default function AccountData({ isAdmin = false }) {
  const { t } = useT();
  const [exporting, setExporting] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await exportMyDataRequest();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "tripsathi-my-data.json";
      link.click();
      URL.revokeObjectURL(url);
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setExporting(false);
    }
  };

  const askToDelete = (event) => {
    event.preventDefault();
    if (!password) {
      setError("Enter your password to continue.");
      return;
    }
    setError("");
    setConfirming(true);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteMyAccountRequest(password);
      resetUserData();
      // A full reload: every signed-in screen and cached value is gone.
      window.location.assign("/");
    } catch (failure) {
      setConfirming(false);
      setError(toApiError(failure).message);
      setDeleting(false);
    }
  };

  return (
    <>
    <Card title={t("Your data")} headingLevel="h2">
      <p>{t("Download a copy of your profile, favourites, trips, checklists, expenses and notifications. It does not include your password or share links.")}</p>
      <Button variant="secondary" leftIcon={<FiDownload size={16} />} onClick={handleExport} loading={exporting}>{t("Download my data")}</Button>
    </Card>

    <Card title={t("Delete account")} headingLevel="h2" className="card--danger">
      {isAdmin ? (
        <p>{t("An administrator account cannot be deleted here. Ask another administrator to change your role first.")}</p>
      ) : (
        <form className="auth__form" onSubmit={askToDelete} noValidate>
          <p>{t("This permanently removes your account, trips, checklists, expenses and notifications. It cannot be undone.")}</p>
          {error && (
            <div className="alert alert--danger auth__alert" role="alert">
              <FiAlertCircle className="alert__icon" size={18} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          <Input
            label={t("Your password")}
            name="deletePassword"
            type="password"
            leftIcon={<FiLock size={18} />}
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError("");
            }}
          />
          <Button type="submit" variant="danger" leftIcon={<FiTrash2 size={16} />}>{t("Delete my account")}</Button>
        </form>
      )}

      <ConfirmDialog
        isOpen={confirming}
        title={t("Delete your account?")}
        message={t("Your account and all your trips will be permanently deleted.")}
        confirmLabel={t("Delete account")}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirming(false)}
      />
    </Card>
    </>
  );
}
