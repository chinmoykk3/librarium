import {
  TbPencil,
  TbTrash,
  TbIdBadge2,
  TbFileCheck,
  TbLock,
  TbLockOpen,
} from "react-icons/tb";

function MemberStatusBadge({ status }) {
  const normalized = String(status || "ACTIVE").toUpperCase();
  if (normalized === "SUSPENDED" || normalized === "EXPIRED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171] px-1.5 py-0.5 text-[10px] font-medium tracking-[0.03em]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
        {normalized}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399] px-1.5 py-0.5 text-[10px] font-medium tracking-[0.03em]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
      {normalized}
    </span>
  );
}

function MemberTable({
  members,
  onEdit,
  onDelete,
  onDownloadCard,
  onDownloadClearance,
  onToggleBlock,
}) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
          <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
            <th className="px-4 py-2.5">Full Name &amp; Code</th>
            <th className="px-4 py-2.5">Email</th>
            <th className="px-4 py-2.5">Phone</th>
            <th className="px-4 py-2.5">Tier &amp; Status</th>
            <th className="px-4 py-2.5">Join Date</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        </thead>

        <tbody>
          {members.length === 0 ? (
            <tr>
              <td
                colSpan="6"
                className="text-center py-12 px-4 text-[14px] text-[var(--text-muted)]"
              >
                No registered members match the current filter.
              </td>
            </tr>
          ) : (
            members.map((member) => {
              const tierLabel =
                member.tier_name || member.membership_type || "";
              const isSuspended =
                String(member.status || "ACTIVE").toUpperCase() === "SUSPENDED";

              return (
                <tr
                  key={member.id}
                  className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      {member.full_name}
                    </div>
                    {member.member_code && (
                      <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] mt-0.5">
                        {member.member_code}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
                    {member.email}
                  </td>

                  <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {member.phone || "—"}
                  </td>

                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {tierLabel ? (
                        <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                          <span className="h-1.5 w-1.5 rounded-[1px] bg-[#475569] dark:bg-[#94A3B8]" />
                          {tierLabel}
                        </span>
                      ) : (
                        <span className="text-[13px] text-[var(--text-muted)]">
                          —
                        </span>
                      )}
                      {member.status && (
                        <MemberStatusBadge status={member.status} />
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {member.join_date
                      ? String(member.join_date).substring(0, 10)
                      : "—"}
                  </td>

                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {onDownloadCard && (
                        <button
                          type="button"
                          onClick={() => onDownloadCard(member)}
                          className="h-8 px-2 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="Issue / View Library ID Card"
                          aria-label={`Issue or view ID Card for ${member.full_name}`}
                        >
                          <TbIdBadge2 size={15} strokeWidth={1.6} />
                          <span className="hidden xl:inline">ID Card</span>
                        </button>
                      )}

                      {onDownloadClearance && (
                        <button
                          type="button"
                          onClick={() => onDownloadClearance(member)}
                          className="h-8 px-2 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="Download No-Dues Clearance Certificate PDF"
                          aria-label={`No-Dues Clearance PDF for ${member.full_name}`}
                        >
                          <TbFileCheck size={15} strokeWidth={1.6} />
                          <span className="hidden xl:inline">Clearance</span>
                        </button>
                      )}

                      {onToggleBlock && (
                        <button
                          type="button"
                          onClick={() => onToggleBlock(member)}
                          className={`p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent transition-colors cursor-pointer ${
                            isSuspended
                              ? "text-[#15803D] dark:text-[#34D399] hover:border-[#BBF7D0] dark:hover:border-[#065F46] hover:bg-[#F0FDF4] dark:hover:bg-[#064E3B]/40"
                              : "text-[var(--text-secondary)] hover:text-[#B45309] dark:hover:text-[#FBBF24] hover:border-[#FDE68A] dark:hover:border-[#78350F] hover:bg-[#FFFBEB] dark:hover:bg-[#451A03]/40"
                          }`}
                          title={
                            isSuspended
                              ? "Reinstate borrowing privileges"
                              : "Suspend borrowing privileges"
                          }
                          aria-label={
                            isSuspended
                              ? `Reinstate ${member.full_name}`
                              : `Suspend ${member.full_name}`
                          }
                        >
                          {isSuspended ? (
                            <TbLockOpen size={15} strokeWidth={1.6} />
                          ) : (
                            <TbLock size={15} strokeWidth={1.6} />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onEdit(member)}
                        className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        title="Edit member"
                        aria-label={`Edit ${member.full_name}`}
                      >
                        <TbPencil size={15} strokeWidth={1.6} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(member)}
                        className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 transition-colors cursor-pointer"
                        title="Delete member"
                        aria-label={`Delete ${member.full_name}`}
                      >
                        <TbTrash size={15} strokeWidth={1.6} />
                      </button>
                    </div>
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

export default MemberTable;
