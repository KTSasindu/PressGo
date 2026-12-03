import { pollWhileVisible } from "../utils/polling.js";
import { useEffect, useRef, useState } from "react";
import apiClient from "../api/apiClient.js";
import { isAuthenticated } from "../utils/authStorage.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import NotificationPanel from "./NotificationPanel.jsx";

function NotificationBell() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [markingAllAsRead, setMarkingAllAsRead] = useState(false);
  const triggerRef = useRef(null);
  const containerRef = useRef(null);
  const authenticated = isAuthenticated();

  useEffect(() => {
    if (!authenticated) {
      setNotifications([]);
      setLoading(false);
      setError("");
      setIsOpen(false);
      return undefined;
    }

    let isMounted = true;

    const fetchNotifications = async (showLoader = true) => {
      try {
        if (isMounted && showLoader) {
          setLoading(true);
          setError("");
        }

        const response = await apiClient.get("/notifications/my");

        if (isMounted) {
          setError("");
          setNotifications(response.data.notifications);
        }
      } catch (fetchError) {
        if (isMounted) {
          setError(getApiErrorMessage(fetchError, "Unable to load notifications right now."));
        }
      } finally {
        if (isMounted && showLoader) {
          setLoading(false);
        }
      }
    };

    fetchNotifications();
    const stopPolling = pollWhileVisible(() => fetchNotifications(false));

    return () => {
      isMounted = false;
      stopPolling();
    };
  }, [authenticated]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleClickOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const onEscape = (event) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("keydown", onEscape);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", onEscape);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (notificationId) => {
    try {
      setUpdatingId(notificationId);
      setError("");

      await apiClient.patch(`/notifications/${notificationId}/read`);

      setNotifications((currentNotifications) =>
        currentNotifications.map((notification) =>
          notification.id === notificationId
            ? { ...notification, isRead: true }
            : notification
        )
      );
    } catch (updateError) {
      setError(getApiErrorMessage(updateError, "Unable to update notification."));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRefresh = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await apiClient.get("/notifications/my");
      setNotifications(response.data.notifications);
    } catch (refreshError) {
      setError(getApiErrorMessage(refreshError, "Unable to refresh notifications right now."));
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAllAsRead = async () => {
    const unreadNotifications = notifications.filter(
      (notification) => !notification?.isRead
    );

    if (unreadNotifications.length === 0) {
      return;
    }

    try {
      setMarkingAllAsRead(true);
      setError("");

      await apiClient.patch("/notifications/my/read");

      setNotifications((currentNotifications) =>
        currentNotifications.map((notification) => ({
          ...notification,
          isRead: true,
        }))
      );
    } catch (updateError) {
      setError(getApiErrorMessage(updateError, "Unable to mark all notifications as read."));
    } finally {
      setMarkingAllAsRead(false);
    }
  };

  if (!authenticated) {
    return null;
  }

  const unreadCount = notifications.filter(
    (notification) => !notification?.isRead
  ).length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((currentValue) => !currentValue)}
        className="relative inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-lg text-white transition hover:border-aqua/40 hover:bg-white/10"
        ref={triggerRef}
        aria-controls={isOpen ? "activity-panel" : undefined}
        aria-label="Toggle notifications"
        aria-expanded={isOpen}
      >
        <span aria-hidden="true">🔔</span>

        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex min-h-6 min-w-6 items-center justify-center rounded-full border border-slate-950/60 bg-coral px-1.5 text-[11px] font-semibold text-slate-950">
            {unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <NotificationPanel
          notifications={notifications}
          loading={loading}
          error={error}
          onMarkAsRead={handleMarkAsRead}
          onMarkAllAsRead={handleMarkAllAsRead}
          onRefresh={handleRefresh}
          updatingId={updatingId}
          markingAllAsRead={markingAllAsRead}
        />
      ) : null}
    </div>
  );
}

export default NotificationBell;
