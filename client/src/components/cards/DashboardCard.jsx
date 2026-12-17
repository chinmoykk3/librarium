function DashboardCard({ title, value, icon, caption, accent = false }) {
  return (
    <div
      className={`bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 ${
        accent ? "border-l-2 border-l-[#B91C1C] dark:border-l-[#DC2626]" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
          {title}
        </span>
        {icon && (
          <span className="text-[var(--text-secondary)] inline-flex items-center justify-center">
            {icon}
          </span>
        )}
      </div>

      <div className="mt-3 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
        {typeof value === "number" ? value.toLocaleString("en-IN") : value}
      </div>

      {caption && (
        <div className="mt-3 pt-2.5 border-t border-[var(--border-hairline)] text-[12px] leading-[16px] text-[var(--text-secondary)]">
          {caption}
        </div>
      )}
    </div>
  );
}

export default DashboardCard;
