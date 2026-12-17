import { useCallback, useEffect, useState } from "react";
import { TbChecks, TbTrash } from "react-icons/tb";

import NotificationItem from "./NotificationItem";
import {
  getNotifications,
  markRead,
  markAllRead,
  clearNotifications,
} from "../../services/notificationService";

function NotificationDropdown({ onCountChange }) {
  const [notifications, setNotifications] = useState([]);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await getNotifications();
      setNotifications(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const data = await getNotifications();
        if (active) {
          setNotifications(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchInitial();
    const interval = setInterval(fetchInitial, 10000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const unread = notifications.filter((n) => !n.is_read).length;

  const handleRead = async (id) => {
    await markRead(id);
    await loadNotifications();
    onCountChange?.();
  };

  const handleMarkAll = async () => {
    await markAllRead();
    await loadNotifications();
    onCountChange?.();
  };

  const handleClear = async () => {
    if (!window.confirm("Clear all notifications?")) return;

    await clearNotifications();
    await loadNotifications();
    onCountChange?.();
  };

  return (
    <div className="absolute right-0 top-11 w-[360px] max-w-[calc(100vw-2rem)] bg-[var(--bg-surface)] rounded-[6px] border border-[var(--border-strong)] shadow-xl overflow-hidden z-50">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-hairline)]">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
          Notifications
        </h2>

        <span
          className={`rounded-[2px] px-1.5 py-0.5 text-[11px] leading-none font-mono font-semibold tabular-nums ${
            unread > 0
              ? "bg-[#DC2626] text-white"
              : "bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--text-secondary)]"
          }`}
        >
          {unread}
        </span>
      </div>

      <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--border-hairline)]">
        {notifications.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--text-muted)]">
            No notifications
          </div>
        ) : (
          notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onRead={handleRead}
            />
          ))
        )}
      </div>

      <div className="flex border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] divide-x divide-[var(--border-hairline)]">
        <button
          type="button"
          onClick={handleMarkAll}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[12px] font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
        >
          <TbChecks size={15} strokeWidth={1.6} />
          <span>Mark all read</span>
        </button>

        <button
          type="button"
          onClick={handleClear}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[12px] font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/30 transition-colors cursor-pointer"
        >
          <TbTrash size={15} strokeWidth={1.6} />
          <span>Clear</span>
        </button>
      </div>
    </div>
  );
}

export default NotificationDropdown;
