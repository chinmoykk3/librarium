import { TbBook2 } from "react-icons/tb";

function MostBorrowedBooks({ books = [] }) {
  const maxBorrow =
    books.length > 0 ? Math.max(...books.map((b) => Number(b.totalBorrowed) || 0), 1) : 1;

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 flex flex-col">
      <div className="flex items-start justify-between gap-3 pb-4 mb-4 border-b border-[var(--border-hairline)]">
        <div>
          <div className="flex items-center gap-2">
            <TbBook2
              size={18}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)] shrink-0"
            />
            <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Most Borrowed Holdings
            </h2>
          </div>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5">
            Highest cumulative circulation titles
          </p>
        </div>
      </div>

      {books.length === 0 ? (
        <div className="py-10 text-center text-[13px] text-[var(--text-secondary)]">
          No borrowing demand statistics available.
        </div>
      ) : (
        <div className="space-y-4">
          {books.map((book, index) => {
            const count = Number(book.totalBorrowed) || 0;
            const widthPct = Math.max(2, Math.min(100, (count / maxBorrow) * 100));

            return (
              <div key={book.id || `${book.title}-${index}`}>
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)] w-6 shrink-0">
                      #{String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[14px] leading-[20px] font-medium text-[var(--text-primary)] truncate">
                      {book.title}
                    </span>
                  </div>

                  <span className="font-mono text-[13px] font-medium tabular-nums text-[var(--text-primary)] shrink-0">
                    {count.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="w-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] h-1.5 rounded-[1px] overflow-hidden">
                  <div
                    className="bg-[#2563EB] h-full rounded-[1px] transition-all duration-500"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default MostBorrowedBooks;
