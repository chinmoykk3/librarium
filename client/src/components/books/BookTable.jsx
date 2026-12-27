import { useState } from "react";
import { TbEye, TbPencil, TbQrcode, TbTrash, TbBook2 } from "react-icons/tb";
import { getUploadUrl } from "../../utils/env";

function BookCoverThumb({ image, title }) {
  const [failed, setFailed] = useState(false);

  const src = getUploadUrl(image);

  if (!src || failed) {
    return (
      <div className="w-9 h-12 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
        <TbBook2 size={16} strokeWidth={1.6} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      onError={() => setFailed(true)}
      className="w-9 h-12 object-cover rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] shrink-0"
    />
  );
}

function BookTable({ books, onEdit, onDelete, onView, onQR }) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] shadow-[var(--shadow-editorial)] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
          <tr className="h-11 font-mono text-[11px] uppercase tracking-[0.1em] font-medium text-[var(--text-secondary)]">
            <th className="px-4 py-2.5 w-16">Cover</th>
            <th className="px-4 py-2.5">Title & Author</th>
            <th className="px-4 py-2.5">Category</th>
            <th className="px-4 py-2.5 text-center">ISBN</th>
            <th className="px-4 py-2.5 text-center">Year</th>
            <th className="px-4 py-2.5 text-center">Stock</th>
            <th className="px-4 py-2.5 text-center">Status</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        </thead>

        <tbody>
          {books.length === 0 ? (
            <tr>
              <td
                colSpan="8"
                className="text-center py-12 px-4 text-[14px] text-[var(--text-muted)]"
              >
                No catalog holdings match the current filter. Try clearing search terms or switching category.
              </td>
            </tr>
          ) : (
            books.map((book) => {
              const isAvailable = Number(book.available) > 0;
              return (
                <tr
                  key={book.id}
                  className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors"
                >
                  <td className="px-4 py-3">
                    <BookCoverThumb image={book.image} title={book.title} />
                  </td>

                  <td className="px-4 py-3">
                    <div className="text-[14px] font-medium text-[var(--text-primary)] leading-5">
                      {book.title}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                      {book.author}
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#475569] dark:bg-[#94A3B8]" />
                      {book.category || "Uncategorized"}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {book.isbn || "—"}
                  </td>

                  <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {book.published_year || "—"}
                  </td>

                  <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums font-medium text-[var(--text-primary)]">
                    {book.available} / {book.quantity}
                  </td>

                  <td className="px-4 py-3 text-center">
                    {isAvailable ? (
                      <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#B6DEC9] bg-[#D0EBDD] text-[#171918] dark:border-[#1E4D36] dark:bg-[#122C20] dark:text-[#8CCBA6] px-2.5 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#168344] dark:bg-[#4BA774]" />
                        Available
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
                        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
                        Out of Stock
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onView && onView(book)}
                        className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                        title="View details"
                        aria-label={`View ${book.title}`}
                      >
                        <TbEye size={15} strokeWidth={1.6} />
                      </button>

                      {onEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(book)}
                          className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                          title="Edit book"
                          aria-label={`Edit ${book.title}`}
                        >
                          <TbPencil size={15} strokeWidth={1.6} />
                        </button>
                      )}

                      {onQR && (
                        <button
                          type="button"
                          onClick={() => onQR(book)}
                          className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                          title="QR code"
                          aria-label={`QR code for ${book.title}`}
                        >
                          <TbQrcode size={15} strokeWidth={1.6} />
                        </button>
                      )}

                      {onDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(book)}
                          className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 transition-colors"
                          title="Delete book"
                          aria-label={`Delete ${book.title}`}
                        >
                          <TbTrash size={15} strokeWidth={1.6} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default BookTable;
