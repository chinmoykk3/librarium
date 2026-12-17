import { TbX } from "react-icons/tb";

function BorrowModal({ open, title, children, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[6px] w-full max-w-lg shadow-xl overflow-visible">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            aria-label="Close modal"
          >
            <TbX size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export default BorrowModal;
