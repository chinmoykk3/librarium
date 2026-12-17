import { TbInbox } from "react-icons/tb";

export function EmptyState({
  title = "No Data Found",
  description = "",
  icon: Icon = TbInbox,
  action = null,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-12 text-center ${className}`}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
        <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
      </div>
      <h2 className="text-[14px] font-medium text-[var(--text-primary)]">
        {title}
      </h2>
      {description && (
        <p className="mt-1 max-w-sm text-[13px] text-[var(--text-secondary)]">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export default EmptyState;
