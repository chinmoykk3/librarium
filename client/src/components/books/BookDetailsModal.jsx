import { useState } from "react";
import {
  TbX,
  TbBook2,
  TbCalendar,
  TbHash,
  TbStack2,
  TbCircleCheck,
} from "react-icons/tb";

function BookDetailsModal({ open, book, onClose }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!open || !book) return null;

  const imageSrc =
    book.image && !book.image.startsWith("http")
      ? `http://localhost:5000/uploads/${book.image}`
      : book.image || null;

  const available = Number(book.available || 0);
  const isAvailable = available > 0;

  return (
    <div className="fixed inset-0 bg-black/75 flex justify-center items-center z-50 p-4">
      <div className="relative bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[6px] shadow-xl max-w-4xl w-full overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Catalog Holding Record
            </h2>
            {book.id && (
              <span className="font-mono text-[12px] text-[var(--text-muted)]">
                #{String(book.id).padStart(4, "0")}
              </span>
            )}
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

        <div className="grid md:grid-cols-12">
          {/* Left Cover Panel */}
          <div className="md:col-span-5 bg-[var(--bg-canvas)] border-b md:border-b-0 md:border-r border-[var(--border-hairline)] flex items-center justify-center p-8">
            <div className="aspect-[2/3] w-56 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden flex items-center justify-center">
              {imageSrc && !imgFailed ? (
                <img
                  src={imageSrc}
                  alt={book.title}
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-[var(--text-muted)] p-4 text-center">
                  <TbBook2 size={36} strokeWidth={1.4} />
                  <span className="text-[11px] font-mono uppercase tracking-[0.06em]">
                    No Cover Image
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Metadata Panel */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-[22px] leading-[28px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    {book.title}
                  </h1>
                  <p className="text-[14px] text-[var(--text-secondary)] mt-1">
                    {book.author}
                  </p>
                </div>

                {isAvailable ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                    <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
                    Available
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                    <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
                    Out of Stock
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 mt-6">
                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbBook2 size={15} strokeWidth={1.6} />
                    <span>Category</span>
                  </div>
                  <div className="text-[14px] font-medium text-[var(--text-primary)] mt-1.5">
                    {book.category || "—"}
                  </div>
                </div>

                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbHash size={15} strokeWidth={1.6} />
                    <span>ISBN</span>
                  </div>
                  <div className="font-mono text-[13px] tabular-nums font-medium text-[var(--text-primary)] mt-1.5">
                    {book.isbn || "—"}
                  </div>
                </div>

                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbCalendar size={15} strokeWidth={1.6} />
                    <span>Published</span>
                  </div>
                  <div className="font-mono text-[13px] tabular-nums font-medium text-[var(--text-primary)] mt-1.5">
                    {book.published_year || "—"}
                  </div>
                </div>

                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbStack2 size={15} strokeWidth={1.6} />
                    <span>Total Copies</span>
                  </div>
                  <div className="font-mono text-[13px] tabular-nums font-medium text-[var(--text-primary)] mt-1.5">
                    {book.quantity}
                  </div>
                </div>
              </div>

              <div className="mt-4 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    Available Copies
                  </span>
                  <div className="text-[28px] leading-[34px] font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                    {book.available}
                  </div>
                </div>

                <TbCircleCheck
                  size={28}
                  strokeWidth={1.6}
                  className={
                    isAvailable
                      ? "text-[#15803D] dark:text-[#34D399]"
                      : "text-[#B91C1C] dark:text-[#F87171]"
                  }
                />
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--border-hairline)] flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors"
              >
                Close Record
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BookDetailsModal;
