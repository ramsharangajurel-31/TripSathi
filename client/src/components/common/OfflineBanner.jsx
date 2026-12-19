import { useEffect, useState } from "react";
import { FiWifiOff } from "react-icons/fi";

import { OFFLINE_COPY_EVENT } from "../../utils/offline";
import useT from "../../hooks/useT";

/**
 * Shown when the browser is offline, or when a trip page came from the saved
 * copy. It says plainly what still works. Hidden when printing.
 */
export default function OfflineBanner() {
  const { t } = useT();
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const [savedCopy, setSavedCopy] = useState(false);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => {
      setOffline(false);
      setSavedCopy(false);
    };
    const copy = () => setSavedCopy(true);

    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    window.addEventListener(OFFLINE_COPY_EVENT, copy);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
      window.removeEventListener(OFFLINE_COPY_EVENT, copy);
    };
  }, []);

  if (!offline && !savedCopy) return null;

  return (
    <div className="offline-banner no-print" role="status">
      <FiWifiOff aria-hidden="true" />
      <p>
        <strong>{offline ? "You are offline." : "Showing your last saved copy."}</strong>{" "}{t("You can read trips you opened before. Saving changes, weather, maps and the assistant need internet.")}</p>
    </div>
  );
}
