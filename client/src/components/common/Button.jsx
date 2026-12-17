const VARIANTS = {
  primary:
    "bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white border border-transparent",
  secondary:
    "bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] border border-[#CBD5E1] dark:bg-[#171E27] dark:hover:bg-[#1D2632] dark:text-[#F1F5F9] dark:border-[#334155]",
  outline:
    "bg-transparent hover:bg-[#F1F5F9] text-[#0F172A] border border-[#CBD5E1] dark:hover:bg-[#1D2632] dark:text-[#F1F5F9] dark:border-[#334155]",
  ghost:
    "bg-transparent hover:bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] border border-transparent hover:border-[#CBD5E1] dark:hover:bg-[#1D2632] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9] dark:hover:border-[#334155]",
  danger:
    "bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#991B1B] dark:hover:bg-[#B91C1C] text-white border border-[#DC2626]/40",
  warning:
    "bg-[#B45309] hover:bg-[#92400E] dark:bg-[#78350F] dark:hover:bg-[#92400E] text-[#FFFBEB] border border-[#D97706]/40",
  success:
    "bg-[#15803D] hover:bg-[#166534] dark:bg-[#065F46] dark:hover:bg-[#047857] text-[#F0FDF4] border border-[#16A34A]/40",
};

const SIZES = {
  sm: "h-8 px-3 text-[12px]",
  md: "h-9 px-4 text-[13px]",
  icon: "h-8 w-8 p-1.5 text-[13px]",
};

export function Button({
  children,
  onClick,
  type = "button",
  variant = "primary",
  size = "md",
  className = "",
  ...props
}) {
  const variantClasses = VARIANTS[variant] || VARIANTS.primary;
  const sizeClasses = SIZES[size] || SIZES.md;

  return (
    <button
      type={type}
      onClick={onClick}
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-[4px] font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses} ${variantClasses} ${className}`}
    >
      {children}
    </button>
  );
}

export default Button;
