import { NavLink, useNavigate } from "react-router-dom";
import {
  TbLayoutGrid,
  TbBook2,
  TbUsers,
  TbArrowsExchange,
  TbCurrencyRupee,
  TbReportAnalytics,
  TbSettings,
  TbUser,
  TbLogout,
  TbX,
  TbClipboardList,
  TbChecklist,
  TbIdBadge2,
  TbTruckDelivery,
  TbClockPlay,
  TbShoppingCart,
  TbArmchair,
  TbCalendarEvent,
  TbPlugConnected,
} from "react-icons/tb";

import LibrariumLogo from "./LibrariumLogo";
import { useAuth } from "../../context/AuthContext";
import { getStoredUser, isAdminUser } from "../../utils/roles";

const operationsNav = [
  { name: "Dashboard", path: "/dashboard", icon: TbLayoutGrid },
  { name: "Books", path: "/books", icon: TbBook2 },
  { name: "Members", path: "/members", icon: TbUsers, adminOnly: true },
  { name: "ID Cards", path: "/id-cards", icon: TbIdBadge2, adminOnly: true },
  { name: "Borrowings", path: "/borrowings", icon: TbArrowsExchange },
  { name: "Transfers", path: "/transfers", icon: TbTruckDelivery, adminOnly: true },
  { name: "Fines", path: "/fines", icon: TbCurrencyRupee },
  { name: "Acquisitions", path: "/acquisitions", icon: TbClipboardList },
  { name: "Procurement", path: "/procurement", icon: TbShoppingCart, adminOnly: true },
  { name: "Spaces", path: "/spaces", icon: TbArmchair },
  { name: "Events", path: "/events", icon: TbCalendarEvent },
  { name: "Audits", path: "/audits", icon: TbChecklist, adminOnly: true },
  { name: "Automation", path: "/automations", icon: TbClockPlay, adminOnly: true },
  { name: "Ecosystem", path: "/ecosystem", icon: TbPlugConnected, adminOnly: true },
  { name: "Reports", path: "/reports", icon: TbReportAnalytics, adminOnly: true },
];

const adminNav = [
  { name: "Settings", path: "/settings", icon: TbSettings, adminOnly: true },
  { name: "Profile", path: "/profile", icon: TbUser },
];

function Sidebar({ isOpen = false, onClose }) {
  const navigate = useNavigate();
  const auth = useAuth();
  const user = getStoredUser(auth?.user);
  const isAdmin = isAdminUser(user);
  const roleLabel = user?.role || "Patron";
  const displayName = user?.full_name || user?.name || "Account";

  const visibleOperationsNav = operationsNav.filter(
    (item) => !item.adminOnly || isAdmin
  );
  const visibleAdminNav = adminNav.filter(
    (item) => !item.adminOnly || isAdmin
  );

  const handleSignOut = () => {
    if (auth?.logout) {
      auth.logout();
    } else {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    }
    onClose?.();
    navigate("/");
  };

  const renderGroup = (label, items) => (
    <div>
      <p className="px-3 mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
        {label}
      </p>
      <div className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.name}
              to={item.path}
              onClick={() => onClose?.()}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-[10px] text-[13px] font-medium transition-colors ${
                  isActive
                    ? "bg-[#171918] text-[#F7F7F3] dark:bg-[#F7F7F3] dark:text-[#171918]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`
              }
            >
              <Icon size={18} strokeWidth={1.6} className="shrink-0" />
              <span>{item.name}</span>
            </NavLink>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      {isOpen && (
        <div
          onClick={() => onClose?.()}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden print:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[252px] shrink-0 bg-[var(--bg-surface)] text-[var(--text-primary)] border-r border-[var(--border-hairline)] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 print:hidden ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-14 px-4 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <LibrariumLogo
              size={24}
              className="text-[#168344] dark:text-[#4BA774] shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-head font-bold tracking-[-0.02em] text-[15px] leading-tight text-[var(--text-primary)]">
                LIBRARIUM
              </span>
              <span className="block font-mono text-[10px] uppercase tracking-[0.1em] leading-tight text-[var(--text-muted)]">
                {isAdmin ? "Operations Console" : "Patron Portal"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
          >
            <TbX size={18} strokeWidth={1.6} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {renderGroup(isAdmin ? "Operations" : "Library Portal", visibleOperationsNav)}
          {renderGroup(isAdmin ? "Administration" : "Account", visibleAdminNav)}
        </nav>

        <div className="p-3 border-t border-[var(--border-hairline)] space-y-2 shrink-0">
          <div className="px-3 py-2 rounded-[10px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[var(--text-primary)] truncate">
              {displayName}
            </span>
            <span className="rounded-[4px] px-1.5 py-0.5 border border-[var(--border-strong)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] shrink-0">
              {roleLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[4px] text-[13px] font-medium text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/30 border border-transparent hover:border-[#FECACA] dark:hover:border-[#7F1D1D] transition-colors cursor-pointer"
          >
            <TbLogout size={18} strokeWidth={1.6} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
