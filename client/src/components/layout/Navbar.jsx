import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  TbBell,
  TbSearch,
  TbBook2,
  TbUsers,
  TbArrowsExchange,
  TbMenu2,
} from "react-icons/tb";

import { globalSearch } from "../../services/searchService";
import { getNotifications } from "../../services/notificationService";
import { useAuth } from "../../context/AuthContext";
import { getStoredUser, isAdminUser } from "../../utils/roles";
import NotificationDropdown from "../notifications/NotificationDropdown";
import ThemeToggle from "../../layouts/ThemeToggle";

function getInitials(name) {
  if (!name) return "AC";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Navbar({ onMenuClick }) {
  const navigate = useNavigate();
  const auth = useAuth();
  const user = getStoredUser(auth?.user);
  const isAdmin = isAdminUser(user);
  const displayName = user?.full_name || user?.name || "Account";
  const roleLabel = user?.role || "Patron";

  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const notifRef = useRef(null);

  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnread = useCallback(async () => {
    try {
      const data = await getNotifications();
      const list = Array.isArray(data) ? data : [];
      setUnreadCount(list.filter((n) => !n.is_read).length);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    const delay = setTimeout(async () => {
      if (!keyword.trim()) {
        setResults([]);
        return;
      }

      try {
        const data = await globalSearch(keyword);
        setResults(Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []);
      } catch (err) {
        console.error(err);
        setResults([]);
      }
    }, 300);

    return () => clearTimeout(delay);
  }, [keyword]);

  useEffect(() => {
    let active = true;

    const fetchUnread = async () => {
      try {
        const data = await getNotifications();
        if (active) {
          const list = Array.isArray(data) ? data : [];
          setUnreadCount(list.filter((n) => !n.is_read).length);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchUnread();
    const interval = setInterval(fetchUnread, 10000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setResults([]);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };

    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const isTyping =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        document.activeElement?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "/" && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setResults([]);
        setShowNotifications(false);
        searchInputRef.current?.blur();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const openResult = (item) => {
    setKeyword("");
    setResults([]);

    switch (item.type) {
      case "book":
        navigate("/books");
        break;
      case "member":
        if (isAdmin) {
          navigate("/members");
        }
        break;
      case "borrowing":
        navigate("/borrowings");
        break;
      default:
        break;
    }
  };

  const renderIcon = (type) => {
    switch (type) {
      case "book":
        return (
          <TbBook2
            size={15}
            strokeWidth={1.6}
            className="text-[#1D4ED8] dark:text-[#60A5FA]"
          />
        );
      case "member":
        return (
          <TbUsers
            size={15}
            strokeWidth={1.6}
            className="text-[#15803D] dark:text-[#34D399]"
          />
        );
      case "borrowing":
        return (
          <TbArrowsExchange
            size={15}
            strokeWidth={1.6}
            className="text-[#B45309] dark:text-[#FBBF24]"
          />
        );
      default:
        return (
          <TbSearch
            size={15}
            strokeWidth={1.6}
            className="text-[var(--text-secondary)]"
          />
        );
    }
  };

  return (
    <header className="sticky top-0 z-30 h-14 bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-8 flex items-center justify-between gap-4 print:hidden">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={() => onMenuClick?.()}
          aria-label="Open navigation"
          className="lg:hidden h-9 w-9 flex items-center justify-center rounded-[4px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0 cursor-pointer"
        >
          <TbMenu2 size={18} strokeWidth={1.6} />
        </button>

        <div className="relative w-full max-w-[360px]" ref={searchRef}>
          <TbSearch
            size={16}
            strokeWidth={1.6}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
          />

          <input
            ref={searchInputRef}
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={
              isAdmin
                ? "Search catalog, members, borrowings..."
                : "Search catalog holdings..."
            }
            className="h-9 w-full rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none pl-9 pr-14 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
          />

          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-[2px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono text-[11px] leading-none text-[var(--text-muted)]">
            Ctrl K
          </kbd>

          {results.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-xl overflow-hidden z-50 divide-y divide-[var(--border-hairline)]">
              {results.map((item, index) => (
                <button
                  key={`${item.type || "item"}-${item.id ?? index}`}
                  type="button"
                  onClick={() => openResult(item)}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-[var(--bg-elevated)] transition-colors text-left cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                    {renderIcon(item.type)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                      {item.title}
                    </h4>
                    <p className="text-[12px] text-[var(--text-muted)] truncate">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <ThemeToggle />

        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowNotifications((prev) => !prev)}
            aria-label="Toggle notifications"
            className="relative h-9 w-9 flex items-center justify-center rounded-[4px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <TbBell size={16} strokeWidth={1.6} />

            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 rounded-[2px] px-1.5 py-0.5 min-w-[18px] text-center text-[11px] leading-none font-mono font-semibold tabular-nums bg-[#DC2626] text-white">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <NotificationDropdown onCountChange={loadUnread} />
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-[4px] hover:bg-[var(--bg-elevated)] border border-transparent hover:border-[var(--border-hairline)] transition-colors text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center font-mono text-[12px] font-semibold text-[var(--text-primary)] shrink-0">
            {getInitials(displayName)}
          </div>

          <div className="hidden md:block leading-tight">
            <span className="block text-[13px] font-medium text-[var(--text-primary)]">
              {displayName}
            </span>
            <span className="block text-[11px] text-[var(--text-muted)]">
              {roleLabel}
            </span>
          </div>
        </button>
      </div>
    </header>
  );
}

export default Navbar;
