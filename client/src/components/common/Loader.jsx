export function Loader({ label = "Loading ledger...", className = "" }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`space-y-5 py-4 ${className}`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((slot) => (
          <div
            key={slot}
            className="h-40 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] animate-pulse motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="h-52 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] animate-pulse motion-reduce:animate-none" />
        <div className="h-52 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] animate-pulse motion-reduce:animate-none" />
      </div>
      {label && (
        <span className="block text-center font-mono text-[12px] tracking-[0.1em] uppercase text-[var(--text-muted)]">
          {label}
        </span>
      )}
    </div>
  );
}

export default Loader;
