import { Bell, Search, BookOpen, Users, Repeat } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { globalSearch } from "../../services/searchService";
import { getNotifications } from "../../services/notificationService";
import NotificationDropdown from "../notifications/NotificationDropdown";

function Navbar() {
  const navigate = useNavigate();

  const boxRef = useRef(null);

  // ============================
  // States
  // ============================

  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState([]);

  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // ============================
  // Load Notification Count
  // ============================

  const loadUnread = async () => {
    try {
      const data = await getNotifications();
      setUnreadCount(data.filter((n) => !n.is_read).length);
    } catch (err) {
      console.error(err);
    }
  };

  // ============================
  // Global Search
  // ============================

  useEffect(() => {
    const delay = setTimeout(async () => {
      if (!keyword.trim()) {
        setResults([]);
        return;
      }

      try {
        const data = await globalSearch(keyword);

        setResults(data.data || data);
      } catch (err) {
        console.error(err);
        setResults([]);
      }
    }, 300);

    return () => clearTimeout(delay);
  }, [keyword]);

  // ============================
  // Notification Refresh
  // ============================

  useEffect(() => {
    loadUnread();

    const interval = setInterval(loadUnread, 10000);

    return () => clearInterval(interval);
  }, []);

  // ============================
  // Close Dropdowns
  // ============================

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setResults([]);
        setShowNotifications(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // ============================
  // Open Search Result
  // ============================

  const openResult = (item) => {
    setKeyword("");
    setResults([]);

    switch (item.type) {
      case "book":
        navigate("/books");
        break;

      case "member":
        navigate("/members");
        break;

      case "borrowing":
        navigate("/borrowings");
        break;

      default:
        break;
    }
  };

  // ============================
  // Icons
  // ============================

  const renderIcon = (type) => {
    switch (type) {
      case "book":
        return <BookOpen size={18} className="text-cyan-400" />;

      case "member":
        return <Users size={18} className="text-green-400" />;

      case "borrowing":
        return <Repeat size={18} className="text-yellow-400" />;

      default:
        return <Search size={18} className="text-gray-400" />;
    }
  };

  return (
    <header className="bg-[#111827] border-b border-gray-800 h-20 flex items-center justify-between px-8">
      {/* Search */}

      <div className="relative w-[420px]" ref={boxRef}>
        <Search className="absolute left-4 top-3.5 text-gray-400" size={18} />

        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Search books, members, borrowings..."
          className="w-full bg-[#1F2937] border border-gray-700 rounded-xl py-3 pl-11 pr-4 text-white placeholder:text-gray-500 outline-none focus:border-cyan-500"
        />

        {results.length > 0 && (
          <div className="absolute mt-2 w-full rounded-2xl bg-[#111827] border border-gray-700 shadow-2xl overflow-hidden z-50">
            {results.map((item, index) => (
              <button
                key={index}
                onClick={() => openResult(item)}
                className="w-full flex items-center gap-3 px-5 py-4 hover:bg-[#1F2937] transition text-left"
              >
                <div className="w-10 h-10 rounded-full bg-[#1F2937] flex items-center justify-center">
                  {renderIcon(item.type)}
                </div>

                <div>
                  <h4 className="text-white font-medium">{item.title}</h4>

                  <p className="text-gray-400 text-sm">{item.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right Section */}

      <div className="flex items-center gap-5">
        {/* Notification */}

        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative bg-[#1F2937] hover:bg-[#374151] p-3 rounded-xl transition"
          >
            <Bell className="text-white" size={20} />

            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white text-xs flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && <NotificationDropdown />}
        </div>

        {/* Profile */}

        <div
          onClick={() => navigate("/profile")}
          className="flex items-center gap-3 cursor-pointer"
        >
          <img
            src="https://ui-avatars.com/api/?name=Admin&background=06b6d4&color=fff"
            alt="Admin"
            className="w-11 h-11 rounded-full border-2 border-cyan-500"
          />

          <div className="hidden lg:block">
            <h4 className="text-white font-semibold">Administrator</h4>

            <p className="text-gray-400 text-sm">Admin</p>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
