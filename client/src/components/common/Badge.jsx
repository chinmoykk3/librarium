const COLOR_VARIANTS = {
  green: {
    badge:
      "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399]",
    dot: "bg-[#15803D] dark:bg-[#34D399]",
  },
  yellow: {
    badge:
      "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] dark:border-[#78350F] dark:bg-[#451A03]/40 dark:text-[#FBBF24]",
    dot: "bg-[#B45309] dark:bg-[#FBBF24]",
  },
  red: {
    badge:
      "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171]",
    dot: "bg-[#B91C1C] dark:bg-[#F87171]",
  },
  blue: {
    badge:
      "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] dark:border-[#1E40AF] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]",
    dot: "bg-[#1D4ED8] dark:bg-[#60A5FA]",
  },
  gray: {
    badge:
      "border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]",
    dot: "bg-[#475569] dark:bg-[#94A3B8]",
  },
};

export function Badge({
  children,
  color = "gray",
  className = "",
  showDot = true,
  ...props
}) {
  const tone = COLOR_VARIANTS[color] || COLOR_VARIANTS.gray;

  return (
    <span
      {...props}
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[11px] font-medium leading-4 tracking-[0.03em] ${tone.badge} ${className}`}
    >
      {showDot && (
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${tone.dot}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

export default Badge;
