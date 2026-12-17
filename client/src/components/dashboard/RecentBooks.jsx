import { Link } from "react-router-dom";
import { TbArrowRight, TbBook2 } from "react-icons/tb";

function RecentBooks({ books = [] }) {
  const rows = books.slice(0, 5);

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
        <div>
          <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Recent Books
          </h2>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5">
            Latest additions to the catalog
          </p>
        </div>

        <Link
          to="/books"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline shrink-0"
        >
          <span>View All</span>
          <TbArrowRight size={14} strokeWidth={1.6} />
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 px-5 text-center gap-2">
          <TbBook2
            size={24}
            strokeWidth={1.6}
            className="text-[var(--text-muted)]"
          />
          <p className="text-[13px] text-[var(--text-secondary)]">
            No recent catalog records found.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {rows.map((book, index) => (
            <div
              key={book.id || `${book.title}-${index}`}
              className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[var(--bg-elevated)]/70 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-7 h-7 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                  <TbBook2 size={15} strokeWidth={1.6} />
                </div>

                <div className="min-w-0">
                  <div className="text-[14px] leading-[20px] font-medium text-[var(--text-primary)] truncate">
                    {book.title}
                  </div>
                  <div className="text-[12px] leading-[16px] text-[var(--text-secondary)] truncate">
                    {book.author}
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] text-[11px] font-medium tracking-[0.03em] shrink-0">
                <span className="w-1.5 h-1.5 rounded-[1px] bg-[#475569] dark:bg-[#94A3B8]" />
                {book.category || "Cataloged"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default RecentBooks;
