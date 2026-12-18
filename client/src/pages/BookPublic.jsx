import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  TbBook2,
  TbAlertSquare,
  TbCopy,
  TbCheck,
  TbDownload,
  TbArrowLeft,
  TbQuote,
  TbStar,
  TbStarFilled,
  TbMessage2,
} from "react-icons/tb";
import { toast } from "react-toastify";

import api, { extractErrorMessage } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { getOpacBook, getOpacCitation } from "../services/bookService";
import {
  getOpacBookReviews,
  createBookReview,
} from "../services/engagementService";
import { getUploadUrl } from "../utils/env";
import LibrariumLogo from "../components/layout/LibrariumLogo";
import ThemeToggle from "../layouts/ThemeToggle";

const CITATION_FORMATS = [
  { id: "bibtex", label: "BibTeX", ext: "bib" },
  { id: "ris", label: "RIS", ext: "ris" },
  { id: "apa", label: "APA", ext: "txt" },
  { id: "mla", label: "MLA", ext: "txt" },
  { id: "chicago", label: "Chicago", ext: "txt" },
];

function buildFallbackCitation(book, format) {
  if (!book) return "";
  const title = book.title || "Untitled";
  const author = book.author || "Unknown Author";
  const year = book.published_year || "n.d.";
  const isbn = book.isbn_13 || book.isbn || "";
  const key = `librarium${book.id || "0"}`;

  switch (format) {
    case "bibtex":
      return `@book{${key},\n  title = {${title}},\n  author = {${author}},\n  year = {${year}}${isbn ? `,\n  isbn = {${isbn}}` : ""}\n}`;
    case "ris":
      return `TY  - BOOK\nTI  - ${title}\nAU  - ${author}\nPY  - ${year}${isbn ? `\nSN  - ${isbn}` : ""}\nER  -`;
    case "apa":
      return `${author} (${year}). ${title}.${isbn ? ` ISBN: ${isbn}.` : ""}`;
    case "mla":
      return `${author}. ${title}. ${year}.`;
    case "chicago":
      return `${author}. ${title}. ${year}.`;
    default:
      return `${author} (${year}). ${title}.`;
  }
}

function CopyStatusTag({ status }) {
  const normalized = String(status || "AVAILABLE").toUpperCase();
  if (normalized === "AVAILABLE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-2 py-0.5 text-[11px] font-medium text-[#15803D] dark:text-[#34D399]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        AVAILABLE
      </span>
    );
  }
  if (normalized === "ISSUED" || normalized === "RESERVED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-2 py-0.5 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
        {normalized}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-2 py-0.5 text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
      {normalized}
    </span>
  );
}

function BookPublic() {
  const { id } = useParams();
  const { user } = useAuth();

  const [book, setBook] = useState(null);
  const [copies, setCopies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [imgFailed, setImgFailed] = useState(false);

  const [citationFormat, setCitationFormat] = useState("bibtex");
  const [citationText, setCitationText] = useState("");
  const [citationLoading, setCitationLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [avgRating, setAvgRating] = useState(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    let active = true;

    const loadBook = async () => {
      try {
        let data = null;
        try {
          data = await getOpacBook(id);
        } catch {
          const legacyRes = await api.get(`/books/${id}`);
          data = legacyRes.data?.data ?? legacyRes.data;
        }

        if (!active) return;

        const normalizedBook = data?.book
          ? { ...data.book, copies: data.copies || data.book.copies || [] }
          : data;

        setBook(normalizedBook || null);
        setCopies(
          Array.isArray(normalizedBook?.copies) ? normalizedBook.copies : []
        );
        setError("");
      } catch (err) {
        console.error(err);
        if (active) {
          setError("Catalog record could not be located.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadBook();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!book) return;
    let active = true;

    const fetchCitation = async () => {
      try {
        const res = await getOpacCitation(id, citationFormat);
        if (!active) return;
        const text =
          typeof res === "string"
            ? res
            : res?.citation || buildFallbackCitation(book, citationFormat);
        setCitationText(text);
      } catch {
        if (active) {
          setCitationText(buildFallbackCitation(book, citationFormat));
        }
      } finally {
        if (active) {
          setCitationLoading(false);
        }
      }
    };

    fetchCitation();
    return () => {
      active = false;
    };
  }, [id, book, citationFormat]);

  useEffect(() => {
    if (!book?.id) return;
    let active = true;

    const fetchReviews = async () => {
      try {
        const res = await getOpacBookReviews(book.id);
        if (!active) return;
        const list = Array.isArray(res?.reviews)
          ? res.reviews
          : Array.isArray(res)
          ? res
          : [];
        setReviews(list);
        setAvgRating(
          res?.average_rating !== undefined && res?.average_rating !== null
            ? Number(res.average_rating)
            : list.length > 0
            ? list.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
              list.length
            : null
        );
        setReviewCount(res?.count ?? res?.total ?? list.length);
      } catch {
        if (active) {
          setReviews([]);
          setAvgRating(null);
          setReviewCount(0);
        }
      }
    };

    fetchReviews();
    return () => {
      active = false;
    };
  }, [book?.id]);

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!book?.id) return;

    try {
      setSubmittingReview(true);
      await createBookReview(book.id, {
        rating: Number(reviewRating),
        review_text: reviewText.trim(),
      });
      setReviewText("");
      setReviewRating(5);
      toast.success("Review published");
      const refreshed = await getOpacBookReviews(book.id);
      const list = Array.isArray(refreshed?.reviews)
        ? refreshed.reviews
        : Array.isArray(refreshed)
        ? refreshed
        : [];
      setReviews(list);
      setAvgRating(
        refreshed?.average_rating !== undefined &&
          refreshed?.average_rating !== null
          ? Number(refreshed.average_rating)
          : list.length > 0
          ? list.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
            list.length
          : null
      );
      setReviewCount(refreshed?.count ?? refreshed?.total ?? list.length);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to publish review"));
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleCopyCitation = async () => {
    if (!citationText) return;
    try {
      await navigator.clipboard.writeText(citationText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadCitation = () => {
    if (!citationText) return;
    const formatMeta = CITATION_FORMATS.find((f) => f.id === citationFormat);
    const ext = formatMeta?.ext || "txt";
    const blob = new Blob([citationText], { type: "text/plain;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `citation-${book?.id || id}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const formattedRecordId = book?.public_id
    ? String(book.public_id)
    : `REC-${String(id || "0").padStart(4, "0")}`;

  const availableCount = Number(
    book?.available_copies ?? book?.available ?? 0
  );
  const totalCount = Number(book?.total_copies ?? book?.quantity ?? 0);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="h-14 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <LibrariumLogo
            size={22}
            className="text-[#1D4ED8] dark:text-[#2563EB] shrink-0"
          />
          <span className="font-serif font-semibold text-[15px] tracking-tight text-[var(--text-primary)]">
            LIBRARIUM
          </span>
          <span className="hidden sm:inline text-[var(--border-strong)]">/</span>
          <span className="hidden sm:inline text-[13px] font-medium text-[var(--text-secondary)] truncate">
            Librarium Public Catalog Record
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/opac"
            className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
          >
            <TbArrowLeft size={14} strokeWidth={1.6} />
            <span>Catalog</span>
          </Link>
          <span className="hidden sm:inline font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
            {formattedRecordId}
          </span>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 w-full max-w-[960px] mx-auto px-4 sm:px-8 py-10">
        {loading ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-12 text-center">
            <p className="font-mono text-[13px] text-[var(--text-muted)]">
              Retrieving catalog record {formattedRecordId}...
            </p>
          </div>
        ) : error || !book ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-10 text-center">
            <div className="inline-flex items-center gap-2 text-[#B91C1C] dark:text-[#F87171] text-[14px] font-medium">
              <TbAlertSquare size={18} strokeWidth={1.6} />
              <span>{error || "Catalog record unavailable."}</span>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <article className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-6 sm:p-8">
              <div className="grid md:grid-cols-[260px_1fr] gap-8 items-start">
                {/* 2:3 Monograph Cover */}
                <div className="aspect-[2/3] w-full max-w-[260px] mx-auto md:mx-0 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] overflow-hidden flex items-center justify-center">
                  {book.image && !imgFailed ? (
                    <img
                      src={getUploadUrl(book.image)}
                      alt={book.title}
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[var(--text-muted)] px-4 text-center">
                      <TbBook2 size={36} strokeWidth={1.6} />
                      <span className="font-mono text-[11px] uppercase tracking-[0.06em]">
                        No Cover Plate
                      </span>
                    </div>
                  )}
                </div>

                {/* Monograph Details */}
                <div className="min-w-0">
                  <div className="mb-4">
                    {availableCount > 0 ? (
                      <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-3 py-1.5 text-[12px] font-medium tracking-[0.02em] text-[#15803D] dark:text-[#34D399]">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
                        <span>Available for Circulation</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3 py-1.5 text-[12px] font-medium tracking-[0.02em] text-[#B91C1C] dark:text-[#F87171]">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
                        <span>Currently Checked Out</span>
                      </div>
                    )}
                  </div>

                  <h1 className="font-serif text-[28px] sm:text-[32px] font-semibold leading-[1.2] tracking-tight text-[var(--text-primary)]">
                    {book.title}
                  </h1>

                  <p className="text-[15px] font-medium text-[var(--text-secondary)] mt-2">
                    {book.author}
                  </p>

                  {book.description && (
                    <p className="text-[13px] leading-relaxed text-[var(--text-secondary)] mt-3">
                      {book.description}
                    </p>
                  )}

                  <dl className="mt-6 border border-[var(--border-hairline)] rounded-[4px] overflow-hidden divide-y divide-[var(--border-hairline)]">
                    <div className="grid grid-cols-[150px_1fr] bg-[var(--bg-surface)]">
                      <dt className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-r border-[var(--border-hairline)]">
                        Author
                      </dt>
                      <dd className="px-4 py-3 text-[14px] text-[var(--text-primary)]">
                        {book.author || "—"}
                      </dd>
                    </div>

                    <div className="grid grid-cols-[150px_1fr] bg-[var(--bg-surface)]">
                      <dt className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-r border-[var(--border-hairline)]">
                        Category
                      </dt>
                      <dd className="px-4 py-3 text-[14px]">
                        <span className="inline-block rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[12px] font-medium text-[var(--text-secondary)]">
                          {book.category || "Uncategorized"}
                        </span>
                      </dd>
                    </div>

                    <div className="grid grid-cols-[150px_1fr] bg-[var(--bg-surface)]">
                      <dt className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-r border-[var(--border-hairline)]">
                        ISBN-13
                      </dt>
                      <dd className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                        {book.isbn_13 || book.isbn || "—"}
                      </dd>
                    </div>

                    {book.call_number && (
                      <div className="grid grid-cols-[150px_1fr] bg-[var(--bg-surface)]">
                        <dt className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-r border-[var(--border-hairline)]">
                          Call Number
                        </dt>
                        <dd className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                          {book.call_number}
                        </dd>
                      </div>
                    )}

                    <div className="grid grid-cols-[150px_1fr] bg-[var(--bg-surface)]">
                      <dt className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-r border-[var(--border-hairline)]">
                        Publication Year
                      </dt>
                      <dd className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                        {book.published_year || "—"}
                      </dd>
                    </div>

                    <div className="grid grid-cols-[150px_1fr] bg-[var(--bg-surface)]">
                      <dt className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-r border-[var(--border-hairline)]">
                        Copies Available
                      </dt>
                      <dd className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                        {availableCount}
                        {totalCount ? ` / ${totalCount}` : ""}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </article>

            {/* Physical Copy Availability */}
            {copies.length > 0 && (
              <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
                <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Physical Holdings &amp; Copy Availability
                    </h2>
                    <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                      Real-time shelf status across accessioned copies
                    </p>
                  </div>
                  <span className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                    {copies.length} {copies.length === 1 ? "copy" : "copies"}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                      <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                        <th className="px-4 py-2">Barcode</th>
                        <th className="px-4 py-2">Shelf Location</th>
                        <th className="px-4 py-2">Condition</th>
                        <th className="px-4 py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {copies.map((copy) => (
                        <tr
                          key={copy.id || copy.barcode}
                          className="border-b border-[var(--border-hairline)] last:border-b-0"
                        >
                          <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                            {copy.barcode}
                          </td>
                          <td className="px-4 py-2.5 text-[13px] text-[var(--text-secondary)]">
                            {copy.shelf_location || "Main Stack"}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-secondary)]">
                            {copy.condition_grade || "GOOD"}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <CopyStatusTag status={copy.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Citation Exporter */}
            <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <TbQuote
                    size={18}
                    strokeWidth={1.6}
                    className="text-[var(--text-secondary)]"
                  />
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Bibliographic Citation Export
                    </h2>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Select a standardized academic citation format to copy or download
                    </p>
                  </div>
                </div>

                <div
                  className="inline-flex flex-wrap items-center bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-[4px] p-0.5"
                  role="group"
                  aria-label="Citation format"
                >
                  {CITATION_FORMATS.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => {
                        setCitationLoading(true);
                        setCitationFormat(fmt.id);
                      }}
                      className={`h-7 px-2.5 rounded-[2px] text-[12px] font-medium transition-colors cursor-pointer ${
                        citationFormat === fmt.id
                          ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              <pre className="rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-4 font-mono text-[12px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap overflow-x-auto">
                {citationLoading
                  ? "Formatting citation..."
                  : citationText || buildFallbackCitation(book, citationFormat)}
              </pre>

              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCopyCitation}
                  className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <TbCheck
                        size={15}
                        strokeWidth={1.6}
                        className="text-[#15803D] dark:text-[#34D399]"
                      />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <TbCopy size={15} strokeWidth={1.6} />
                      <span>Copy Citation</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCitation}
                  className="h-8 px-3 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <TbDownload size={15} strokeWidth={1.6} />
                  <span>Download</span>
                </button>
              </div>
            </section>

            {/* Patron Reviews & Ratings */}
            <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                <div className="flex items-center gap-2">
                  <TbMessage2
                    size={18}
                    strokeWidth={1.6}
                    className="text-[var(--text-secondary)]"
                  />
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Patron Reviews &amp; Ratings
                    </h2>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Verified catalog commentary from registered library members
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5">
                  <TbStarFilled
                    size={14}
                    className="text-[#D97706] dark:text-[#FBBF24]"
                  />
                  <span className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {avgRating !== null ? avgRating.toFixed(1) : "—"}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
                  </span>
                </div>
              </div>

              {user ? (
                <form
                  onSubmit={handleSubmitReview}
                  className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                      Rate this holding
                    </span>
                    <div
                      className="inline-flex items-center gap-1"
                      role="radiogroup"
                      aria-label="Rating out of 5"
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          aria-label={`${star} star${star > 1 ? "s" : ""}`}
                          className="p-1 rounded-[2px] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          {star <= reviewRating ? (
                            <TbStarFilled
                              size={16}
                              className="text-[#D97706] dark:text-[#FBBF24]"
                            />
                          ) : (
                            <TbStar
                              size={16}
                              strokeWidth={1.6}
                              className="text-[var(--text-muted)]"
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    required
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="Share a concise review or course recommendation..."
                    className="w-full rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-2.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingReview || !reviewText.trim()}
                      className="h-8 px-3.5 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[12px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      {submittingReview ? "Publishing..." : "Post Review"}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-[12px] text-[var(--text-muted)]">
                  <Link
                    to="/"
                    className="text-[#1D4ED8] dark:text-[#60A5FA] hover:underline font-medium"
                  >
                    Sign in
                  </Link>{" "}
                  with your institutional account to publish a review.
                </p>
              )}

              {reviews.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)] py-4 text-center">
                  No published reviews for this holding yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="py-3.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium text-[var(--text-primary)]">
                            {rev.reviewer_name || rev.full_name || "Patron"}
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) =>
                              s <= Number(rev.rating || 0) ? (
                                <TbStarFilled
                                  key={s}
                                  size={12}
                                  className="text-[#D97706] dark:text-[#FBBF24]"
                                />
                              ) : (
                                <TbStar
                                  key={s}
                                  size={12}
                                  strokeWidth={1.6}
                                  className="text-[var(--text-muted)]"
                                />
                              )
                            )}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {rev.created_at
                            ? String(rev.created_at).slice(0, 10)
                            : ""}
                        </span>
                      </div>
                      <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                        {rev.review_text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default BookPublic;
