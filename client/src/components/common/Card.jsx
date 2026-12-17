export function Card({ children, className = "", ...props }) {
  return (
    <div
      {...props}
      className={`rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] ${className}`}
    >
      {children}
    </div>
  );
}

export default Card;
