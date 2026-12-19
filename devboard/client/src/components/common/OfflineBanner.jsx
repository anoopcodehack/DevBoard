import React, { useEffect, useState } from "react";
import { readOfflineQueue } from "../../utils/offlineQueue";

const OfflineBanner = () => {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [dismissed, setDismissed] = useState(false);
  const [pendingCount, setPendingCount] = useState(() => readOfflineQueue().length);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setDismissed(false);
    };
    const handleOffline = () => setIsOnline(false);
    const handleQueue = (e) => {
      setPendingCount(e.detail?.count ?? readOfflineQueue().length);
    };
    setIsOnline(navigator.onLine);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("devboard-offline-queue-changed", handleQueue);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("devboard-offline-queue-changed", handleQueue);
    };
  }, []);

  if (isOnline || dismissed) return null;

  return (
    <div
      role="alert"
      className="no-print fixed top-0 left-0 right-0 z-[100] bg-red-600 text-white text-xs text-center font-medium py-2 px-4"
    >
      {pendingCount > 0
        ? `You're offline. ${pendingCount} change${pendingCount === 1 ? "" : "s"} queued — will auto-sync when reconnected.`
        : "You're offline. Changes are queued locally until you reconnect."}
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss offline banner"
        className="mx-4 px-1.5 py-0.5 rounded bg-white/20 hover:bg-white/30 text-[11px] leading-none"
      >
        ×
      </button>
    </div>
  );
};

export default OfflineBanner;
