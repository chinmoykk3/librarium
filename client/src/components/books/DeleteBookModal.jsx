import { TbAlertSquare, TbX } from "react-icons/tb";

function DeleteBookModal({ open, book, onClose, onConfirm }) {
  if (!open || !book) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[6px] w-full max-w-md shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-[#B91C1C] dark:text-[#F87171]">
            <TbAlertSquare size={18} strokeWidth={1.6} />
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Delete Catalog Record
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            aria-label="Close modal"
          >
            <TbX size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="p-6">
          <p className="text-[14px] text-[var(--text-secondary)]">
            Confirm removal of{" "}
            <span className="font-semibold text-[var(--text-primary)]">
              {book.title}
            </span>{" "}
            from catalog holdings. This action cannot be undone.
          </p>

          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={() => onConfirm(book)}
              className="h-9 px-4 rounded-[4px] bg-[#991B1B] hover:bg-[#B91C1C] text-white border border-[#DC2626]/40 text-[13px] font-medium transition-colors"
            >
              Delete Book
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DeleteBookModal;
