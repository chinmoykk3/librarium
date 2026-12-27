const VARIANT_STYLES = {
  dark: {
    card: "bg-[#171918] text-[#F7F7F3] border-[#171918] dark:bg-[#141A22] dark:border-[#2B3544]",
    label: "text-[#D0EBDD]/80",
    value: "text-[#FFFFFF]",
    caption: "border-white/15 text-[#E5E2D9]/80",
    icon: "text-[#D0EBDD]",
  },
  mint: {
    card: "bg-[#D0EBDD] text-[#171918] border-[#B6DEC9] dark:bg-[#122C20] dark:text-[#D0EBDD] dark:border-[#1E4D36]",
    label: "text-[#171918]/75 dark:text-[#8CCBA6]",
    value: "text-[#171918] dark:text-[#FFFFFF]",
    caption:
      "border-[#171918]/15 dark:border-white/10 text-[#171918]/80 dark:text-[#D0EBDD]/80",
    icon: "text-[#168344] dark:text-[#4BA774]",
  },
  yellow: {
    card: "bg-[#F1DE56] text-[#171918] border-[#DFC93B] dark:bg-[#31290C] dark:text-[#F1DE56] dark:border-[#5C4C14]",
    label: "text-[#171918]/80 dark:text-[#F1DE56]/85",
    value: "text-[#171918] dark:text-[#FFF8C2]",
    caption:
      "border-[#171918]/15 dark:border-[#F1DE56]/20 text-[#171918]/85 dark:text-[#F1DE56]/85",
    icon: "text-[#B87919] dark:text-[#F1DE56]",
  },
  white: {
    card: "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)]",
    label: "text-[var(--text-muted)]",
    value: "text-[var(--text-primary)]",
    caption: "border-[var(--border-hairline)] text-[var(--text-secondary)]",
    icon: "text-[#168344] dark:text-[#4BA774]",
  },
};

function StatCard({ title, value, caption, icon: Icon, variant = "white" }) {
  const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.white;
  const formattedValue =
    typeof value === "number" ? value.toLocaleString("en-IN") : value;

  return (
    <div
      className={`rounded-[20px] border p-6 sm:p-7 shadow-[var(--shadow-editorial)] transition-colors ${styles.card}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-mono text-[12px] leading-[16px] font-medium uppercase tracking-[0.12em] ${styles.label}`}
        >
          {title}
        </span>
        {Icon && (
          <Icon
            size={18}
            strokeWidth={1.6}
            className={`${styles.icon} shrink-0`}
          />
        )}
      </div>

      <div
        className={`mt-4 font-head text-[clamp(2rem,3.6vw,3rem)] leading-[1.05] font-bold tracking-[-0.03em] tabular-nums ${styles.value}`}
      >
        {formattedValue}
      </div>

      {caption && (
        <div
          className={`mt-4 pt-3 border-t text-[12px] leading-[16px] ${styles.caption}`}
        >
          {caption}
        </div>
      )}
    </div>
  );
}

export default StatCard;
