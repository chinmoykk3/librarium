import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  TbBook2,
  TbSearch,
  TbChevronLeft,
  TbChevronRight,
  TbArrowUpRight,
  TbLogin,
  TbAlertSquare,
} from "react-icons/tb";

import LibrariumLogo from "../components/layout/LibrariumLogo";
import ThemeToggle from "../layouts/ThemeToggle";
import { getOpacBooks } from "../services/bookService";
import { getUploadUrl } from "../utils/env";

const PAGE_LIMIT = 12;

function Opac() {
  const [books, setBooks] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [failedImages, setFailedImages] = useState({});

  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      try {
        const params = {
          page,
          limit: PAGE_LIMIT,
        };
        if (query.trim()) params.q = query.trim();
        if (category !== "All") params.category = category;
        if (availableOnly) params.availableOnly = "true";

        const result = await getOpacBooks(params);
        if (!active) return;

        const list = Array.isArray(result?.items) ? result.items : [];
        setBooks(list);
        setMeta(result?.meta || null);
        setError("");
      } catch (err) {
        console.error(err);
        if (active) {
          setError("Unable to load public catalog holdings.");
          setBooks([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadCatalog();
    return () => {
      active = false;
    };
  }, [query, category, availableOnly, page]);

  const categories = useMemo(() => {
    const discovered = books.map((item) => item.category).filter(Boolean);
    return ["All", ...Array.from(new Set(discovered))];
  }, [books]);

  const totalRecords = meta?.total ?? books.length;
  const totalPages = Math.max(
    1,
    meta?.totalPages ?? Math.ceil(totalRecords / PAGE_LIMIT)
  );

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setQuery(searchInput);
  };

  return (
    <div className="min-h-screen text-[var(--text-primary)] flex flex-col">
      <header className="h-14 sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <LibrariumLogo
            size={22}
            className="text-[#168344] dark:text-[#4BA774] shrink-0"
          />
          <span className="font-head font-bold text-[15px] tracking-[-0.02em] text-[var(--text-primary)]">
            LIBRARIUM
          </span>
          <span className="hidden sm:inline text-[var(--border-strong)]">/</span>
          <span className="hidden sm:inline text-[13px] font-medium text-[var(--text-secondary)] truncate">
            Online Public Access Catalog (OPAC)
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <Link
            to="/"
            className="h-9 px-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <TbLogin size={16} strokeWidth={1.6} />
            <span>Staff Sign In</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-8">
        <div className="pb-6 mb-6 border-b border-[var(--border-hairline)] flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Public Holdings Directory
            </p>
            <h1 className="font-head text-[clamp(1.75rem,3.5vw,2.75rem)] leading-[1.08] font-bold tracking-[-0.03em] text-[var(--text-primary)] mt-1.5">
              Librarium Catalog Search
            </h1>
            <p className="text-[14px] text-[var(--text-secondary)] mt-1">
              Search institutional holdings, verify copy availability, and export bibliographic citations.
            </p>
          </div>

          <div className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
            {totalRecords} {totalRecords === 1 ? "title" : "titles"} indexed
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <form
          onSubmit={handleSearchSubmit}
          className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] shadow-[var(--shadow-editorial)] p-4 sm:p-5 mb-6 flex flex-wrap items-center gap-3"
        >
          <div className="relative flex-1 min-w-[240px]">
            <TbSearch
              size={16}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by title, author, ISBN, or call number..."
              className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setLoading(true);
              setPage(1);
              setCategory(e.target.value);
            }}
            aria-label="Filter by category"
            className="h-9 px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "All" ? "All Categories" : cat}
              </option>
            ))}
          </select>

          <label className="h-9 px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] inline-flex items-center gap-2 text-[13px] text-[var(--text-primary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setLoading(true);
                setPage(1);
                setAvailableOnly(e.target.checked);
              }}
              className="rounded-[2px] accent-[#2563EB]"
            />
            <span>Available Only</span>
          </label>

          <button
            type="submit"
            className="h-9 px-5 rounded-[12px] bg-[#171918] hover:bg-[#2A2D2B] text-[#F7F7F3] dark:bg-[#F7F7F3] dark:hover:bg-[#E5E2D9] dark:text-[#171918] text-[13px] font-semibold transition-colors cursor-pointer"
          >
            Search
          </button>

          {(query || category !== "All" || availableOnly) && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setSearchInput("");
                setQuery("");
                setCategory("All");
                setAvailableOnly(false);
                setPage(1);
              }}
              className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Reset
            </button>
          )}
        </form>

        {/* Results */}
        {loading ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-12 text-center">
            <p className="font-mono text-[13px] text-[var(--text-muted)]">
              Querying public catalog records...
            </p>
          </div>
        ) : error ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-10 text-center">
            <div className="inline-flex items-center gap-2 text-[#B91C1C] dark:text-[#F87171] text-[14px] font-medium">
              <TbAlertSquare size={18} strokeWidth={1.6} />
              <span>{error}</span>
            </div>
          </div>
        ) : books.length === 0 ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-12 text-center">
            <p className="text-[14px] font-medium text-[var(--text-primary)]">
              No matching holdings found
            </p>
            <p className="text-[13px] text-[var(--text-muted)] mt-1">
              Try broadening your search terms or clearing active category filters.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {books.map((book) => {
              const recordKey = book.public_id || book.id;
              const availableCopies = Number(
                book.available_copies ?? book.available ?? 0
              );
              const totalCopies = Number(
                book.total_copies ?? book.quantity ?? 0
              );
              const isAvailable = availableCopies > 0;
              const imgUrl = getUploadUrl(book.image);
              const imgBroken = Boolean(failedImages[book.id]);

              return (
                <article
                  key={recordKey}
                  className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] shadow-[var(--shadow-editorial)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="flex gap-4 min-w-0">
                    <div className="w-16 h-24 shrink-0 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] overflow-hidden flex items-center justify-center">
                      {imgUrl && !imgBroken ? (
                        <img
                          src={imgUrl}
                          alt={book.title}
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [book.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <TbBook2
                          size={22}
                          strokeWidth={1.6}
                          className="text-[var(--text-muted)]"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        {isAvailable ? (
                          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#B6DEC9] dark:border-[#1E4D36] bg-[#D0EBDD] dark:bg-[#122C20] px-2.5 py-0.5 text-[11px] font-medium text-[#171918] dark:text-[#8CCBA6]">
                            <span className="h-1.5 w-1.5 rounded-[1px] bg-[#168344] dark:bg-[#4BA774]" />
                            Available
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-2 py-0.5 text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171]">
                            <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
                            Checked Out
                          </span>
                        )}

                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {availableCopies}/{totalCopies} copies
                        </span>
                      </div>

                      <h2 className="text-[15px] font-semibold leading-snug text-[var(--text-primary)] line-clamp-2">
                        {book.title}
                      </h2>
                      <p className="text-[13px] text-[var(--text-secondary)] truncate mt-0.5">
                        {book.author || "Unknown Author"}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                        {book.category && (
                          <span className="rounded-[2px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                            {book.category}
                          </span>
                        )}
                        {(book.isbn_13 || book.isbn) && (
                          <span className="font-mono tabular-nums text-[var(--text-muted)]">
                            {book.isbn_13 || book.isbn}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {book.call_number ||
                        (book.published_year ? `Pub. ${book.published_year}` : "Catalog Record")}
                    </span>

                    <Link
                      to={`/book/${recordKey}`}
                      className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors"
                    >
                      <span>View Holding</span>
                      <TbArrowUpRight size={14} strokeWidth={1.6} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && totalPages > 1 && (
          <div className="flex items-center justify-between mt-6">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((prev) => Math.max(1, prev - 1));
              }}
              className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <TbChevronLeft size={15} strokeWidth={1.6} />
              <span>Previous</span>
            </button>

            <span className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
              Page {page} of {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => {
                setLoading(true);
                setPage((prev) => Math.min(totalPages, prev + 1));
              }}
              className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <span>Next</span>
              <TbChevronRight size={15} strokeWidth={1.6} />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default Opac;
