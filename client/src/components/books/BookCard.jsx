import { useState } from "react";
import { TbEye, TbPencil, TbTrash, TbQrcode, TbBook2 } from "react-icons/tb";
import { getUploadUrl } from "../../utils/env";

function BookCard({ book, onView, onEdit, onDelete, onQR }) {
  const [imgFailed, setImgFailed] = useState(false);

  const imageSrc = getUploadUrl(book.image);

  const isAvailable = Number(book.available) > 0;

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] shadow-[var(--shadow-editorial)] overflow-hidden flex flex-col">
      {/* 3:4 Cover Frame */}
      <div className="aspect-[3/4] w-full bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] overflow-hidden flex items-center justify-center">
        {imageSrc && !imgFailed ? (
          <img
            src={imageSrc}
            alt={book.title}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 text-[var(--text-muted)] p-4 text-center">
            <TbBook2 size={32} strokeWidth={1.4} />
            <span className="text-[11px] font-mono uppercase tracking-[0.06em]">
              No Cover Image
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em] truncate max-w-[60%]">
            <span className="h-1.5 w-1.5 rounded-[1px] bg-[#475569] dark:bg-[#94A3B8] shrink-0" />
            <span className="truncate">{book.category || "General"}</span>
          </span>

          {isAvailable ? (
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#B6DEC9] bg-[#D0EBDD] text-[#171918] dark:border-[#1E4D36] dark:bg-[#122C20] dark:text-[#8CCBA6] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em] shrink-0">
              <span className="h-1.5 w-1.5 rounded-[1px] bg-[#168344] dark:bg-[#4BA774]" />
              In Stock
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em] shrink-0">
              <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
              Out
            </span>
          )}
        </div>

        <h2 className="text-[15px] font-semibold text-[var(--text-primary)] line-clamp-1 mt-3">
          {book.title}
        </h2>
        <p className="text-[13px] text-[var(--text-secondary)] line-clamp-1 mt-0.5">
          {book.author}
        </p>

        <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] space-y-1.5 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">ISBN</span>
            <span className="font-mono tabular-nums text-[var(--text-secondary)] truncate">
              {book.isbn || "—"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Stock</span>
            <span className="font-mono tabular-nums font-medium text-[var(--text-primary)]">
              {book.available} / {book.quantity}
            </span>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div
        className={`grid ${
          onEdit && onDelete ? "grid-cols-4" : onEdit || onDelete ? "grid-cols-3" : "grid-cols-2"
        } border-t border-[var(--border-hairline)] divide-x divide-[var(--border-hairline)] bg-[var(--bg-elevated)]/50`}
      >
        <button
          type="button"
          onClick={() => onView(book)}
          className="h-9 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
          title="View details"
          aria-label={`View ${book.title}`}
        >
          <TbEye size={15} strokeWidth={1.6} />
        </button>

        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(book)}
            className="h-9 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
            title="Edit book"
            aria-label={`Edit ${book.title}`}
          >
            <TbPencil size={15} strokeWidth={1.6} />
          </button>
        )}

        <button
          type="button"
          onClick={() => onQR(book)}
          className="h-9 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
          title="QR code"
          aria-label={`QR code for ${book.title}`}
        >
          <TbQrcode size={15} strokeWidth={1.6} />
        </button>

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(book)}
            className="h-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 transition-colors"
            title="Delete book"
            aria-label={`Delete ${book.title}`}
          >
            <TbTrash size={15} strokeWidth={1.6} />
          </button>
        )}
      </div>
    </div>
  );
}

export default BookCard;
