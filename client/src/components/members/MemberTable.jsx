import { TbPencil, TbTrash } from "react-icons/tb";

function MemberTable({ members, onEdit, onDelete }) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
          <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
            <th className="px-4 py-2.5">Full Name</th>
            <th className="px-4 py-2.5">Email</th>
            <th className="px-4 py-2.5">Phone</th>
            <th className="px-4 py-2.5">Membership Tier</th>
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
            members.map((member) => (
              <tr
                key={member.id}
                className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors"
              >
                <td className="px-4 py-3 text-[14px] font-medium text-[var(--text-primary)]">
                  {member.full_name}
                </td>

                <td className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
                  {member.email}
                </td>

                <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                  {member.phone || "—"}
                </td>

                <td className="px-4 py-3">
                  {member.membership_type ? (
                    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#475569] dark:bg-[#94A3B8]" />
                      {member.membership_type}
                    </span>
                  ) : (
                    <span className="text-[13px] text-[var(--text-muted)]">—</span>
                  )}
                </td>

                <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                  {member.join_date ? member.join_date.substring(0, 10) : "—"}
                </td>

                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEdit(member)}
                      className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                      title="Edit member"
                      aria-label={`Edit ${member.full_name}`}
                    >
                      <TbPencil size={15} strokeWidth={1.6} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(member)}
                      className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 transition-colors"
                      title="Delete member"
                      aria-label={`Delete ${member.full_name}`}
                    >
                      <TbTrash size={15} strokeWidth={1.6} />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default MemberTable;
