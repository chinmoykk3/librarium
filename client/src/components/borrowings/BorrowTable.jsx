import {
  TbCheck,
  TbArrowBackUp,
  TbRefresh,
  TbAlertSquare,
} from "react-icons/tb";

function getStatusBadge(status) {
  const normalized = String(status || "").toUpperCase();

  if (normalized === "RETURNED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        Returned
      </span>
    );
  }

  if (normalized === "OVERDUE" || normalized === "LOST") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
        {normalized === "LOST" ? "Lost" : "Overdue"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] dark:border-[#78350F] dark:bg-[#451A03]/40 dark:text-[#FBBF24] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
      Issued
    </span>
  );
}

function BorrowTable({ borrowings, onReturn, onRenew, onMarkLost }) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] shadow-[var(--shadow-editorial)] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
          <tr className="h-11 font-mono text-[11px] uppercase tracking-[0.1em] font-medium text-[var(--text-secondary)]">
            <th className="px-4 py-2.5">Book Title &amp; Barcode</th>
            <th className="px-4 py-2.5">Member</th>
            <th className="px-4 py-2.5 text-center">Issue Date</th>
            <th className="px-4 py-2.5 text-center">Due Date</th>
            <th className="px-4 py-2.5 text-center">Status</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        </thead>

        <tbody>
          {borrowings.length === 0 ? (
            <tr>
              <td
                colSpan="6"
                className="text-center py-12 px-4 text-[14px] text-[var(--text-muted)]"
              >
                No circulation records found. Active checkouts and loan history will appear here.
              </td>
            </tr>
          ) : (
            borrowings.map((borrow) => {
              const normalized = String(borrow.status || "").toUpperCase();
              const isActive =
                normalized === "ISSUED" || normalized === "OVERDUE";

              return (
                <tr
                  key={borrow.id}
                  className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      {borrow.title}
                    </div>
                    {(borrow.copy_barcode || borrow.barcode) && (
                      <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] mt-0.5">
                        {borrow.copy_barcode || borrow.barcode}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <div className="text-[13px] text-[var(--text-secondary)]">
                      {borrow.full_name}
                    </div>
                    {borrow.member_code && (
                      <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] mt-0.5">
                        {borrow.member_code}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {borrow.issue_date
                      ? String(borrow.issue_date).split("T")[0]
                      : "—"}
                  </td>

                  <td className="px-4 py-3 text-center">
                    <div className="font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                      {borrow.due_date
                        ? String(borrow.due_date).split("T")[0]
                        : "—"}
                    </div>
                    {Number(borrow.renewal_count || 0) > 0 && (
                      <div className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] mt-0.5">
                        Renewed ×{borrow.renewal_count}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 text-center">
                    {getStatusBadge(borrow.status)}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {isActive ? (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onRenew && (
                          <button
                            type="button"
                            onClick={() => onRenew(borrow)}
                            className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Renew loan"
                          >
                            <TbRefresh size={14} strokeWidth={1.6} />
                            <span>Renew</span>
                          </button>
                        )}
                        {onReturn && (
                          <button
                            type="button"
                            onClick={() => onReturn(borrow)}
                            className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <TbArrowBackUp size={15} strokeWidth={1.6} />
                            <span>Return</span>
                          </button>
                        )}
                        {onMarkLost && (
                          <button
                            type="button"
                            onClick={() => onMarkLost(borrow)}
                            className="h-8 px-2.5 rounded-[4px] border border-[var(--border-hairline)] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Mark lost & assess replacement fine"
                          >
                            <TbAlertSquare size={14} strokeWidth={1.6} />
                            <span>Lost</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="inline-flex flex-col items-end">
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-muted)]">
                          <TbCheck
                            size={15}
                            strokeWidth={1.6}
                            className={
                              normalized === "LOST"
                                ? "text-[#B91C1C] dark:text-[#F87171]"
                                : "text-[#15803D] dark:text-[#34D399]"
                            }
                          />
                          <span>
                            {normalized === "LOST" ? "Marked Lost" : "Returned"}
                          </span>
                        </span>
                        {borrow.return_condition && (
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            {borrow.return_condition}
                          </span>
                        )}
                      </div>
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
