export function Loader({ label = "Loading records...", className = "" }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 py-10 ${className}`}
    >
      <div className="h-1 w-44 overflow-hidden rounded-[2px] bg-[var(--bg-subtle)]">
        <div className="librarium-loader-bar h-full w-2/5 rounded-[2px] bg-[#1D4ED8] dark:bg-[#2563EB]" />
      </div>
      {label && (
        <span className="font-mono text-[12px] tracking-[0.02em] text-[var(--text-muted)]">
          {label}
        </span>
      )}
    </div>
  );
}

export default Loader;
