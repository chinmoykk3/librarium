import { Link } from "react-router-dom";
import { TbAlertSquare, TbArrowRight, TbCheck, TbUser } from "react-icons/tb";

function OverdueBooks({ books = [] }) {
  const sortedBooks = [...books].sort(
    (a, b) => (Number(b.overdueDays) || 0) - (Number(a.overdueDays) || 0)
  );

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <TbAlertSquare
              size={18}
              strokeWidth={1.6}
              className="text-[#B91C1C] dark:text-[#F87171] shrink-0"
            />
            <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Overdue Returns
            </h2>
          </div>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5">
            Sorted descending by days past scheduled return
          </p>
        </div>

        <Link
          to="/borrowings"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline shrink-0"
        >
          <span>View Ledger</span>
          <TbArrowRight size={14} strokeWidth={1.6} />
        </Link>
      </div>

      {sortedBooks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 px-5 text-center gap-2">
          <div className="w-8 h-8 rounded-[4px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399] flex items-center justify-center">
            <TbCheck size={18} strokeWidth={1.6} />
          </div>
          <p className="text-[13px] font-medium text-[var(--text-primary)]">
            No overdue loans on record
          </p>
          <p className="text-[12px] text-[var(--text-secondary)]">
            All active circulations are within their due window.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {sortedBooks.map((book, index) => (
            <div
              key={book.id || `${book.title}-${index}`}
              className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[var(--bg-elevated)]/70 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[14px] leading-[20px] font-medium text-[var(--text-primary)] truncate">
                  {book.title}
                </div>
                <div className="flex items-center gap-1.5 text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5 truncate">
                  <TbUser
                    size={13}
                    strokeWidth={1.6}
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                  <span className="truncate">{book.full_name}</span>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171] font-mono text-[11px] font-medium tabular-nums shrink-0">
                <span className="w-1.5 h-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
                {Number(book.overdueDays || 0)} Days
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default OverdueBooks;
