export function Input({ className = "", ...props }) {
  return (
    <input
      {...props}
      className={`h-9 w-full rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    />
  );
}

export default Input;
