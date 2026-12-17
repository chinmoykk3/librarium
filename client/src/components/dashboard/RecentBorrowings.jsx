import { Link } from "react-router-dom";
import { TbArrowRight, TbArrowsExchange, TbUser } from "react-icons/tb";

function RecentBorrowings({ borrowings = [] }) {
  const rows = borrowings.slice(0, 5);

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
        <div>
          <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Recent Borrowings
          </h2>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5">
            Latest circulation ledger activity
          </p>
        </div>

        <Link
          to="/borrowings"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline shrink-0"
        >
          <span>View All</span>
          <TbArrowRight size={14} strokeWidth={1.6} />
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 px-5 text-center gap-2">
          <TbArrowsExchange
            size={24}
            strokeWidth={1.6}
            className="text-[var(--text-muted)]"
          />
          <p className="text-[13px] text-[var(--text-secondary)]">
            No recent circulation records found.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {rows.map((borrow, index) => {
            const isIssued = borrow.status === "Issued";

            return (
              <div
                key={borrow.id || `${borrow.title}-${index}`}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[var(--bg-elevated)]/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                    <TbArrowsExchange size={15} strokeWidth={1.6} />
                  </div>

                  <div className="min-w-0">
                    <div className="text-[14px] leading-[20px] font-medium text-[var(--text-primary)] truncate">
                      {borrow.title}
                    </div>
                    <div className="flex items-center gap-1.5 text-[12px] leading-[16px] text-[var(--text-secondary)] truncate">
                      <TbUser
                        size={13}
                        strokeWidth={1.6}
                        className="shrink-0 text-[var(--text-muted)]"
                      />
                      <span className="truncate">{borrow.full_name}</span>
                    </div>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border text-[11px] font-medium tracking-[0.03em] shrink-0 ${
                    isIssued
                      ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] dark:border-[#78350F] dark:bg-[#451A03]/40 dark:text-[#FBBF24]"
                      : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399]"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-[1px] ${
                      isIssued
                        ? "bg-[#B45309] dark:bg-[#FBBF24]"
                        : "bg-[#15803D] dark:bg-[#34D399]"
                    }`}
                  />
                  {borrow.status}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default RecentBorrowings;
