import { useNavigate } from "react-router-dom";
import { TbArrowsExchange, TbCalendar, TbReportAnalytics } from "react-icons/tb";
import { useAuth } from "../../context/AuthContext";
import { getStoredUser, isAdminUser } from "../../utils/roles";

function DashboardHeader() {
  const navigate = useNavigate();
  const auth = useAuth();
  const user = getStoredUser(auth?.user);

  const now = new Date();
  const year = now.getFullYear();
  const isoDate = `${year}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const weekday = now
    .toLocaleDateString("en-US", { weekday: "short" })
    .toUpperCase();

  const isAdmin = isAdminUser(user);
  const handle = user?.email ? `@${user.email.split("@")[0]}` : "@patron";

  return (
    <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-5 pb-7 mb-7 border-b border-[var(--border-hairline)]">
      <div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
          <span>{year} LEDGER IN REVIEW</span>
          <span>·</span>
          <span>{handle}</span>
        </div>
        <h1 className="font-head text-[clamp(1.85rem,3.6vw,2.75rem)] leading-[1.08] font-bold tracking-[-0.03em] text-[var(--text-primary)] mt-2">
          {isAdmin ? "Operations Overview" : "Library Overview"}
        </h1>
        <p className="text-[14px] leading-[22px] text-[var(--text-secondary)] mt-1.5">
          {isAdmin
            ? "Editorial ledger of catalog holdings, circulation velocity, and patron standing."
            : "Your reading activity, active checkouts, and catalog collection snapshot."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className="h-10 px-3.5 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] flex items-center gap-2 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]"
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
            className="h-10 px-4 rounded-[14px] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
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
            className="h-10 px-5 rounded-[14px] bg-[#171918] hover:bg-[#2A2D2B] text-[#F7F7F3] dark:bg-[#F7F7F3] dark:hover:bg-[#E5E2D9] dark:text-[#171918] text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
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
