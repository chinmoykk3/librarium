import { useEffect, useState } from "react";
import { CheckCheck, Trash2 } from "lucide-react";

import NotificationItem from "./NotificationItem";

import {
  getNotifications,
  markRead,
  markAllRead,
  clearNotifications,
} from "../../services/notificationService";

function NotificationDropdown() {
  const [notifications, setNotifications] = useState([]);

  const loadNotifications = async () => {
    try {
      const data = await getNotifications();
      setNotifications(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadNotifications();

    const interval = setInterval(loadNotifications, 10000);

    return () => clearInterval(interval);
  }, []);

  const unread = notifications.filter((n) => !n.is_read).length;

  const handleRead = async (id) => {
    await markRead(id);
    loadNotifications();
  };

  const handleMarkAll = async () => {
    await markAllRead();
    loadNotifications();
  };

  const handleClear = async () => {
    if (!window.confirm("Clear all notifications?")) return;

    await clearNotifications();
    loadNotifications();
  };

  return (
    <div className="absolute right-0 top-16 w-[420px] bg-[#111827] rounded-2xl border border-gray-700 shadow-2xl overflow-hidden z-50">
      {/* Header */}

      <div className="flex justify-between items-center px-6 py-5 border-b border-gray-700">
        <h2 className="text-white text-xl font-bold">Notifications</h2>

        <span className="bg-red-500 text-white px-3 py-1 rounded-full text-sm">
          {unread}
        </span>
      </div>

      {/* List */}

      <div className="max-h-[420px] overflow-y-auto">
        {notifications.length === 0 ? (
          <div className="text-center py-14 text-gray-400">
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

      {/* Footer */}

      <div className="flex border-t border-gray-700">
        <button
          onClick={handleMarkAll}
          className="flex-1 flex justify-center items-center gap-2 py-4 hover:bg-[#1F2937] text-cyan-400"
        >
          <CheckCheck size={18} />
          Mark All
        </button>

        <button
          onClick={handleClear}
          className="flex-1 flex justify-center items-center gap-2 py-4 hover:bg-[#1F2937] text-red-400"
        >
          <Trash2 size={18} />
          Clear All
        </button>
      </div>
    </div>
  );
}

export default NotificationDropdown;
