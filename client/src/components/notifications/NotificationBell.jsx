import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";

import { getNotifications } from "../../services/notificationService";
import NotificationDropdown from "./NotificationDropdown";

function NotificationBell() {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);

  const bellRef = useRef(null);

  useEffect(() => {
    loadNotifications();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (bellRef.current && !bellRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const loadNotifications = async () => {
    try {
      const data = await getNotifications();
      setNotifications(data);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div ref={bellRef} className="relative">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="relative bg-[#111827] border border-gray-800 p-4 rounded-2xl hover:bg-[#1F2937] transition"
      >
        <Bell className="text-white" size={22} />

        {notifications.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
            {notifications.length}
          </span>
        )}
      </button>

      {open && <NotificationDropdown notifications={notifications} />}
    </div>
  );
}

export default NotificationBell;
