import { TbClock } from "react-icons/tb";

function RecentActivity({ activities = [] }) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center gap-2">
        <TbClock
          size={18}
          strokeWidth={1.6}
          className="text-[var(--text-secondary)] shrink-0"
        />
        <div>
          <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Recent Activity
          </h2>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
            Chronological operations audit log
          </p>
        </div>
      </div>

      {activities.length === 0 ? (
        <div className="py-10 px-5 text-center text-[13px] text-[var(--text-secondary)]">
          No activity entries recorded.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {activities.slice(0, 5).map((item, index) => (
            <div
              key={item.id || index}
              className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[var(--bg-elevated)]/70 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-1.5 h-1.5 rounded-[1px] bg-[#2563EB] shrink-0" />
                <span className="text-[13px] text-[var(--text-primary)] truncate">
                  {item.message || item.title}
                </span>
              </div>
              {item.created_at && (
                <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)] shrink-0">
                  {String(item.created_at).slice(0, 10)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default RecentActivity;
