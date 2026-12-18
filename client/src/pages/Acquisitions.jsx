import { useEffect, useState } from "react";
import {
  TbPlus,
  TbThumbUp,
  TbThumbUpFilled,
  TbBook2,
  TbCheck,
  TbX,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage } from "../api/axios";
import {
  getAcquisitionRequests,
  createAcquisitionRequest,
  voteAcquisitionRequest,
  updateAcquisitionRequest,
} from "../services/engagementService";

const STATUS_OPTIONS = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "ORDERED",
  "RECEIVED",
  "DECLINED",
];

function StatusBadge({ status }) {
  const normalized = String(status || "SUBMITTED").toUpperCase();
  if (normalized === "APPROVED" || normalized === "RECEIVED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-2 py-0.5 text-[11px] font-medium text-[#15803D] dark:text-[#34D399]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        {normalized}
      </span>
    );
  }
  if (normalized === "DECLINED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-2 py-0.5 text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
        DECLINED
      </span>
    );
  }
  if (normalized === "UNDER_REVIEW" || normalized === "ORDERED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-2 py-0.5 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
        {normalized}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[var(--text-muted)]" />
      {normalized}
    </span>
  );
}

function Acquisitions() {
  const { user } = useAuth();
  const isAdmin =
    ["ADMIN", "SUPER_ADMIN", "LIBRARIAN"].includes(
      String(user?.role || "").toUpperCase()
    );

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: "",
    author: "",
    isbn: "",
    category: "",
    reason: "",
  });

  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewForm, setReviewForm] = useState({
    status: "UNDER_REVIEW",
    review_notes: "",
  });
  const [savingReview, setSavingReview] = useState(false);

  const loadRequests = async () => {
    try {
      const data = await getAcquisitionRequests();
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(
        extractErrorMessage(err, "Unable to load acquisition requests")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const data = await getAcquisitionRequests();
        if (active) {
          setRequests(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (active) {
          console.error(err);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchInitial();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmitSuggestion = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Book title is required");
      return;
    }

    try {
      setSubmitting(true);
      await createAcquisitionRequest({
        title: form.title.trim(),
        author: form.author.trim() || null,
        isbn: form.isbn.trim() || null,
        category: form.category.trim() || null,
        reason: form.reason.trim() || null,
      });
      toast.success("Acquisition suggestion submitted");
      setForm({ title: "", author: "", isbn: "", category: "", reason: "" });
      setFormOpen(false);
      await loadRequests();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to submit suggestion"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleVote = async (item) => {
    try {
      await voteAcquisitionRequest(item.id);
      await loadRequests();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to update vote"));
    }
  };

  const openReviewModal = (item) => {
    setReviewTarget(item);
    setReviewForm({
      status: String(item.status || "SUBMITTED").toUpperCase(),
      review_notes: item.review_notes || "",
    });
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;

    try {
      setSavingReview(true);
      await updateAcquisitionRequest(reviewTarget.id, {
        status: reviewForm.status,
        review_notes: reviewForm.review_notes.trim() || null,
      });
      toast.success("Request status updated");
      setReviewTarget(null);
      await loadRequests();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to update request status"));
    } finally {
      setSavingReview(false);
    }
  };

  const filtered =
    statusFilter === "ALL"
      ? requests
      : requests.filter(
          (item) => String(item.status || "").toUpperCase() === statusFilter
        );

  const inputClass =
    "h-9 w-full px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]";

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Acquisitions &amp; Book Suggestions
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Patron purchase recommendations, community upvoting, and procurement review queue
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter suggestions by status"
            className="h-9 px-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
          >
            <option value="ALL">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt.replace("_", " ")}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <TbPlus size={16} strokeWidth={1.6} />
            <span>Suggest Book</span>
          </button>
        </div>
      </div>

      {/* Suggestion Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmitSuggestion}
          className="mb-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
            <div className="flex items-center gap-2">
              <TbBook2
                size={18}
                strokeWidth={1.6}
                className="text-[var(--text-secondary)]"
              />
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Submit Purchase Suggestion
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
              aria-label="Close suggestion form"
            >
              <TbX size={16} strokeWidth={1.6} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="acq-title"
                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Title *
              </label>
              <input
                id="acq-title"
                type="text"
                required
                placeholder="Book or journal title"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="acq-author"
                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Author
              </label>
              <input
                id="acq-author"
                type="text"
                placeholder="Primary author"
                value={form.author}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, author: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="acq-isbn"
                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                ISBN
              </label>
              <input
                id="acq-isbn"
                type="text"
                placeholder="ISBN-10 or ISBN-13"
                value={form.isbn}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, isbn: e.target.value }))
                }
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label
                htmlFor="acq-category"
                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Category / Subject
              </label>
              <input
                id="acq-category"
                type="text"
                placeholder="e.g. Computer Science"
                value={form.category}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, category: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="acq-reason"
                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Justification / Course Reference
              </label>
              <input
                id="acq-reason"
                type="text"
                placeholder="Why should the library acquire this title?"
                value={form.reason}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, reason: e.target.value }))
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <TbCheck size={16} strokeWidth={1.6} />
              <span>{submitting ? "Submitting..." : "Submit Request"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Requests Ledger */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
            <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
              <th className="px-4 py-2.5">Suggested Title</th>
              <th className="px-4 py-2.5">Category &amp; ISBN</th>
              <th className="px-4 py-2.5">Requested By</th>
              <th className="px-4 py-2.5 text-center">Votes</th>
              <th className="px-4 py-2.5 text-center">Status</th>
              {isAdmin && (
                <th className="px-4 py-2.5 text-right">Workflow</th>
              )}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={isAdmin ? 6 : 5}
                  className="text-center py-12 text-[13px] font-mono text-[var(--text-muted)]"
                >
                  Loading acquisition requests...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={isAdmin ? 6 : 5}
                  className="text-center py-12 text-[14px] text-[var(--text-muted)]"
                >
                  No acquisition suggestions found.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const voted = Boolean(item.user_voted);
                const votes = Number(item.upvotes ?? item.vote_count ?? 0);

                return (
                  <tr
                    key={item.id}
                    className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="text-[14px] font-medium text-[var(--text-primary)]">
                        {item.title}
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)]">
                        {item.author || "Author unspecified"}
                      </div>
                      {item.reason && (
                        <div className="text-[12px] text-[var(--text-muted)] mt-0.5 line-clamp-2">
                          {item.reason}
                        </div>
                      )}
                      {item.review_notes && (
                        <div className="text-[11px] font-mono text-[var(--text-secondary)] mt-1 border-l-2 border-[#2563EB] pl-2">
                          Note: {item.review_notes}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {item.category && (
                        <span className="inline-block rounded-[2px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                          {item.category}
                        </span>
                      )}
                      {item.isbn && (
                        <div className="font-mono text-[12px] tabular-nums text-[var(--text-muted)] mt-1">
                          {item.isbn}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
                      {item.requester_name ||
                        item.requested_by_name ||
                        `User #${item.requested_by_user_id || "—"}`}
                    </td>

                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleVote(item)}
                        className={`h-8 px-2.5 rounded-[4px] border text-[12px] font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          voted
                            ? "border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#172554]/50 text-[#1D4ED8] dark:text-[#93C5FD]"
                            : "border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                        }`}
                        aria-label={`Upvote ${item.title}`}
                      >
                        {voted ? (
                          <TbThumbUpFilled size={14} />
                        ) : (
                          <TbThumbUp size={14} strokeWidth={1.6} />
                        )}
                        <span>{votes}</span>
                      </button>
                    </td>

                    <td className="px-4 py-3 text-center">
                      <StatusBadge status={item.status} />
                    </td>

                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openReviewModal(item)}
                          className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer"
                        >
                          Review
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Admin Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[6px] overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Update Acquisition Status
              </h2>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <TbX size={16} strokeWidth={1.6} />
              </button>
            </div>

            <form onSubmit={handleSaveReview} className="p-5 space-y-4">
              <div className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                <p className="text-[14px] font-medium text-[var(--text-primary)]">
                  {reviewTarget.title}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  {reviewTarget.author || "Author unspecified"}
                </p>
              </div>

              <div>
                <label
                  htmlFor="review-status"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Decision Status
                </label>
                <select
                  id="review-status"
                  value={reviewForm.status}
                  onChange={(e) =>
                    setReviewForm((prev) => ({
                      ...prev,
                      status: e.target.value,
                    }))
                  }
                  className={inputClass}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="review-notes"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Review Notes
                </label>
                <textarea
                  id="review-notes"
                  rows={3}
                  value={reviewForm.review_notes}
                  onChange={(e) =>
                    setReviewForm((prev) => ({
                      ...prev,
                      review_notes: e.target.value,
                    }))
                  }
                  placeholder="Budget approval, PO reference, or decline reason..."
                  className="w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] p-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingReview}
                  className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium disabled:opacity-60 cursor-pointer"
                >
                  {savingReview ? "Saving..." : "Save Decision"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

export default Acquisitions;
