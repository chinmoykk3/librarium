import { TbCheck, TbArrowBackUp } from "react-icons/tb";

function BorrowTable({ borrowings, onReturn }) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
          <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
            <th className="px-4 py-2.5">Book Title</th>
            <th className="px-4 py-2.5">Member</th>
            <th className="px-4 py-2.5 text-center">Issue Date</th>
            <th className="px-4 py-2.5 text-center">Due Date</th>
            <th className="px-4 py-2.5 text-center">Status</th>
            <th className="px-4 py-2.5 text-right">Action</th>
          </tr>
        </thead>

        <tbody>
          {borrowings.length === 0 ? (
            <tr>
              <td
                colSpan="6"
                className="text-center py-12 px-4 text-[14px] text-[var(--text-muted)]"
              >
                No circulation records found.
              </td>
            </tr>
          ) : (
            borrowings.map((borrow) => {
              const isIssued = borrow.status === "Issued";

              return (
                <tr
                  key={borrow.id}
                  className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors"
                >
                  <td className="px-4 py-3 text-[14px] font-medium text-[var(--text-primary)]">
                    {borrow.title}
                  </td>

                  <td className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
                    {borrow.full_name}
                  </td>

                  <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {borrow.issue_date ? borrow.issue_date.split("T")[0] : "—"}
                  </td>

                  <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {borrow.due_date ? borrow.due_date.split("T")[0] : "—"}
                  </td>

                  <td className="px-4 py-3 text-center">
                    {isIssued ? (
                      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] dark:border-[#78350F] dark:bg-[#451A03]/40 dark:text-[#FBBF24] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
                        Issued
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
                        Returned
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {isIssued ? (
                      <button
                        type="button"
                        onClick={() => onReturn(borrow.id)}
                        className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <TbArrowBackUp size={15} strokeWidth={1.6} />
                        <span>Mark Returned</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-muted)]">
                        <TbCheck
                          size={15}
                          strokeWidth={1.6}
                          className="text-[#15803D] dark:text-[#34D399]"
                        />
                        <span>Returned</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default BorrowTable;
