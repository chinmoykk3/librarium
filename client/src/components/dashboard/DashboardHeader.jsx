import { useNavigate } from "react-router-dom";
import { TbArrowsExchange, TbCalendar, TbReportAnalytics } from "react-icons/tb";
import { useAuth } from "../../context/AuthContext";
import { getStoredUser, isAdminUser } from "../../utils/roles";

function DashboardHeader() {
  const navigate = useNavigate();
  const auth = useAuth();
  const user = getStoredUser(auth?.user);

  const now = new Date();
  const isoDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const weekday = now
    .toLocaleDateString("en-US", { weekday: "short" })
    .toUpperCase();

  const isAdmin = isAdminUser(user);

  return (
    <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4 pb-6 mb-6 border-b border-[var(--border-hairline)]">
      <div>
        <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {isAdmin ? "Operations Overview" : "Library Overview"}
        </h1>
        <p className="text-[13px] leading-[20px] text-[var(--text-secondary)] mt-1">
          {isAdmin
            ? "Catalog inventory, patron circulation, and overdue monitoring ledger."
            : "Catalog availability, circulation activity, and reading insights."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className="h-9 px-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center gap-2 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]"
          aria-label="Current system date"
        >
          <TbCalendar size={16} strokeWidth={1.6} className="shrink-0" />
          <span>
            {isoDate} · {weekday}
          </span>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate("/reports")}
            className="h-9 px-3.5 rounded-[4px] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <TbReportAnalytics
              size={16}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)]"
            />
            <span>Reports</span>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate("/issue-book")}
            className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <TbArrowsExchange size={16} strokeWidth={1.6} />
            <span>Issue Circulation</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default DashboardHeader;
