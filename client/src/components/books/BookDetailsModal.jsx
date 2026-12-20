import { useEffect, useState } from "react";
import {
  TbX,
  TbBook2,
  TbCalendar,
  TbHash,
  TbStack2,
  TbCircleCheck,
  TbBarcode,
  TbPlus,
  TbFileText,
  TbExternalLink,
  TbLock,
} from "react-icons/tb";
import { toast } from "react-toastify";

import { API_ORIGIN, getUploadUrl } from "../../utils/env";
import { extractErrorMessage } from "../../api/axios";
import { addBookCopy, getBookCopies } from "../../services/bookService";
import {
  createBookAsset,
  getBookAssets,
  getSignedAssetUrl,
} from "../../services/phase3Service";
import { useAuth } from "../../context/AuthContext";
import { getStoredUser, isAdminUser } from "../../utils/roles";

function CopyStatusBadge({ status }) {
  const normalized = String(status || "AVAILABLE").toUpperCase();
  if (normalized === "AVAILABLE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-1.5 py-0.5 text-[10px] font-medium text-[#15803D] dark:text-[#34D399]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        {normalized}
      </span>
    );
  }
  if (normalized === "ISSUED" || normalized === "RESERVED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-1.5 py-0.5 text-[10px] font-medium text-[#B45309] dark:text-[#FBBF24]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
        {normalized}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-1.5 py-0.5 text-[10px] font-medium text-[#B91C1C] dark:text-[#F87171]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
      {normalized}
    </span>
  );
}

function BookDetailsModal({ open, book, onClose, onCopyAdded }) {
  const auth = useAuth();
  const isAdmin = isAdminUser(getStoredUser(auth?.user));
  const [imgFailed, setImgFailed] = useState(false);
  const [copies, setCopies] = useState([]);
  const [copiesLoading, setCopiesLoading] = useState(false);
  const [addingCopy, setAddingCopy] = useState(false);
  const [copyForm, setCopyForm] = useState({
    barcode: "",
    shelf_location: "",
    condition_grade: "GOOD",
  });
  const [assets, setAssets] = useState([]);
  const [addingAsset, setAddingAsset] = useState(false);
  const [openingAssetId, setOpeningAssetId] = useState(null);
  const [assetForm, setAssetForm] = useState({
    title: "",
    format: "PDF",
    external_url: "",
  });

  useEffect(() => {
    if (!open || !book?.id) return;
    let active = true;

    const loadDetails = async () => {
      try {
        const [copyRows, assetRows] = await Promise.all([
          getBookCopies(book.id),
          getBookAssets(book.id).catch(() => []),
        ]);
        if (!active) return;
        setCopies(Array.isArray(copyRows) ? copyRows : []);
        setAssets(Array.isArray(assetRows) ? assetRows : []);
      } catch {
        if (active) {
          setCopies([]);
          setAssets([]);
        }
      } finally {
        if (active) {
          setCopiesLoading(false);
        }
      }
    };

    loadDetails();
    return () => {
      active = false;
    };
  }, [open, book?.id]);

  const handleOpenSignedAsset = async (asset) => {
    setOpeningAssetId(asset.id);
    try {
      const signed = await getSignedAssetUrl(asset.id);
      const targetUrl = `${API_ORIGIN}${signed.signed_url}?redirect=true`;
      toast.info(`Signed link active (${signed.expires_in_seconds}s)`);
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Failed to generate signed URL"));
    } finally {
      setOpeningAssetId(null);
    }
  };

  const handleAddAsset = async (e) => {
    e.preventDefault();
    if (!book?.id || !assetForm.title.trim() || !assetForm.external_url.trim()) {
      toast.error("Asset title and external URL are required");
      return;
    }

    setAddingAsset(true);
    try {
      const created = await createBookAsset(book.id, {
        title: assetForm.title.trim(),
        format: assetForm.format,
        external_url: assetForm.external_url.trim(),
      });
      setAssets((prev) => [created, ...prev]);
      setAssetForm({
        title: "",
        format: "PDF",
        external_url: "",
      });
      toast.success("Digital asset attached");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Failed to attach digital asset"));
    } finally {
      setAddingAsset(false);
    }
  };

  if (!open || !book) return null;

  const imageSrc = getUploadUrl(book.image);

  const available =
    copies.length > 0
      ? copies.filter(
          (c) => String(c.status || "").toUpperCase() === "AVAILABLE"
        ).length
      : Number(book.available || 0);
  const totalCopies =
    copies.length > 0 ? copies.length : Number(book.quantity || 0);
  const isAvailable = available > 0;

  const handleAddCopy = async (e) => {
    e.preventDefault();
    try {
      setAddingCopy(true);
      setCopiesLoading(true);
      const payload = {
        condition_grade: copyForm.condition_grade,
      };
      if (copyForm.barcode.trim()) {
        payload.barcode = copyForm.barcode.trim();
      }
      if (copyForm.shelf_location.trim()) {
        payload.shelf_location = copyForm.shelf_location.trim();
      }

      await addBookCopy(book.id, payload);
      const updated = await getBookCopies(book.id);
      setCopies(Array.isArray(updated) ? updated : []);
      setCopyForm({
        barcode: "",
        shelf_location: "",
        condition_grade: "GOOD",
      });
      toast.success("Physical copy accessioned");
      onCopyAdded?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to add physical copy"));
    } finally {
      setAddingCopy(false);
      setCopiesLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 flex justify-center items-center z-50 p-4 overflow-y-auto">
      <div className="relative bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[6px] shadow-xl max-w-5xl w-full overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Catalog Holding Record
            </h2>
            {book.id && (
              <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
                #{String(book.id).padStart(4, "0")}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <TbX size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="grid md:grid-cols-12">
          {/* Left Cover Panel */}
          <div className="md:col-span-4 bg-[var(--bg-canvas)] border-b md:border-b-0 md:border-r border-[var(--border-hairline)] flex items-center justify-center p-6">
            <div className="aspect-[2/3] w-52 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden flex items-center justify-center">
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

          {/* Right Metadata & Physical Copies Panel */}
          <div className="md:col-span-8 p-6 flex flex-col justify-between gap-5">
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbBook2 size={14} strokeWidth={1.6} />
                    <span>Category</span>
                  </div>
                  <div className="text-[13px] font-medium text-[var(--text-primary)] mt-1 truncate">
                    {book.category || "—"}
                  </div>
                </div>

                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbHash size={14} strokeWidth={1.6} />
                    <span>ISBN</span>
                  </div>
                  <div className="font-mono text-[12px] tabular-nums font-medium text-[var(--text-primary)] mt-1 truncate">
                    {book.isbn_13 || book.isbn || "—"}
                  </div>
                </div>

                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbCalendar size={14} strokeWidth={1.6} />
                    <span>Published</span>
                  </div>
                  <div className="font-mono text-[12px] tabular-nums font-medium text-[var(--text-primary)] mt-1">
                    {book.published_year || "—"}
                  </div>
                </div>

                <div className="bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-[4px] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <TbStack2 size={14} strokeWidth={1.6} />
                    <span>Stock</span>
                  </div>
                  <div className="font-mono text-[12px] tabular-nums font-medium text-[var(--text-primary)] mt-1 flex items-center gap-1.5">
                    <span>
                      {available} / {totalCopies}
                    </span>
                    <TbCircleCheck
                      size={14}
                      strokeWidth={1.6}
                      className={
                        isAvailable
                          ? "text-[#15803D] dark:text-[#34D399]"
                          : "text-[#B91C1C] dark:text-[#F87171]"
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Physical Copies & Barcodes */}
              <div className="mt-5 border border-[var(--border-hairline)] rounded-[4px] overflow-hidden">
                <div className="px-4 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--text-primary)]">
                    <TbBarcode size={16} strokeWidth={1.6} />
                    <span>Physical Copies &amp; Barcodes</span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {copiesLoading
                      ? "Loading..."
                      : `${copies.length} ${copies.length === 1 ? "copy" : "copies"}`}
                  </span>
                </div>

                <div className="max-h-44 overflow-y-auto">
                  {copies.length === 0 ? (
                    <div className="px-4 py-5 text-center text-[12px] text-[var(--text-muted)]">
                      No physical copy barcodes recorded yet.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] sticky top-0">
                        <tr className="h-8 text-[10px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                          <th className="px-3 py-1.5">Barcode</th>
                          <th className="px-3 py-1.5">Shelf Location</th>
                          <th className="px-3 py-1.5">Condition</th>
                          <th className="px-3 py-1.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {copies.map((copy) => (
                          <tr
                            key={copy.id || copy.barcode}
                            className="border-b border-[var(--border-hairline)] last:border-b-0"
                          >
                            <td className="px-3 py-2 font-mono text-[12px] tabular-nums text-[var(--text-primary)]">
                              {copy.barcode}
                            </td>
                            <td className="px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                              {copy.shelf_location || "Main Stack"}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
                              {copy.condition_grade || "GOOD"}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <CopyStatusBadge status={copy.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Quick Add Copy Form (Admin only) */}
                {isAdmin && (
                  <form
                    onSubmit={handleAddCopy}
                    className="p-3 bg-[var(--bg-elevated)] border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-[1fr_1fr_110px_auto] gap-2 items-center"
                  >
                    <input
                      type="text"
                      placeholder="Barcode (auto if blank)"
                      value={copyForm.barcode}
                      onChange={(e) =>
                        setCopyForm((prev) => ({
                          ...prev,
                          barcode: e.target.value,
                        }))
                      }
                      className="h-8 px-2.5 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                    />
                    <input
                      type="text"
                      placeholder="Shelf location (e.g. A-04)"
                      value={copyForm.shelf_location}
                      onChange={(e) =>
                        setCopyForm((prev) => ({
                          ...prev,
                          shelf_location: e.target.value,
                        }))
                      }
                      className="h-8 px-2.5 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                    />
                    <select
                      value={copyForm.condition_grade}
                      onChange={(e) =>
                        setCopyForm((prev) => ({
                          ...prev,
                          condition_grade: e.target.value,
                        }))
                      }
                      aria-label="Copy condition"
                      className="h-8 px-2 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[12px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                    >
                      <option value="NEW">NEW</option>
                      <option value="GOOD">GOOD</option>
                      <option value="FAIR">FAIR</option>
                    </select>
                    <button
                      type="submit"
                      disabled={addingCopy}
                      className="h-8 px-3 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <TbPlus size={14} strokeWidth={1.6} />
                      <span>{addingCopy ? "Adding..." : "Add Copy"}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <TbFileText size={14} strokeWidth={1.6} />
                  <span>Digital E-Resources ({assets.length})</span>
                </p>
                <span className="text-[11px] font-mono text-[var(--text-muted)] flex items-center gap-1">
                  <TbLock size={12} strokeWidth={1.6} />
                  <span>HMAC Signed URLs</span>
                </span>
              </div>

              {assets.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  No digital assets linked to this title yet.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {assets.map((asset) => (
                    <div
                      key={asset.id}
                      className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-[4px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[12px]"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">
                          {asset.title}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--text-muted)]">
                          {asset.format} · {asset.max_concurrent_seats || 10} seats
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={openingAssetId === asset.id}
                        onClick={() => handleOpenSignedAsset(asset)}
                        className="h-7 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-primary)] flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <TbExternalLink size={13} strokeWidth={1.6} />
                        <span>
                          {openingAssetId === asset.id ? "Signing..." : "Open Signed Link"}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {isAdmin && (
                <form onSubmit={handleAddAsset} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    placeholder="E-resource title"
                    value={assetForm.title}
                    onChange={(e) => setAssetForm({ ...assetForm, title: e.target.value })}
                    className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                  />
                  <select
                    value={assetForm.format}
                    onChange={(e) => setAssetForm({ ...assetForm, format: e.target.value })}
                    className="h-8 px-2 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                  >
                    <option value="PDF">PDF</option>
                    <option value="EPUB">EPUB</option>
                    <option value="AUDIO">AUDIO</option>
                    <option value="LINK">LINK</option>
                  </select>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={assetForm.external_url}
                    onChange={(e) => setAssetForm({ ...assetForm, external_url: e.target.value })}
                    className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)] font-mono"
                  />
                  <button
                    type="submit"
                    disabled={addingAsset}
                    className="h-8 px-3 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <TbPlus size={14} strokeWidth={1.6} />
                    <span>{addingAsset ? "Saving..." : "Attach Asset"}</span>
                  </button>
                </form>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium transition-colors cursor-pointer"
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
