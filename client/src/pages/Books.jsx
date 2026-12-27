import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  TbTable,
  TbLayoutGrid,
  TbSearch,
  TbFileSpreadsheet,
  TbFileTypePdf,
  TbPlus,
  TbChevronLeft,
  TbChevronRight,
  TbUpload,
  TbBarcode,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";

import BookTable from "../components/books/BookTable";
import BookModal from "../components/books/BookModal";
import BookForm from "../components/books/BookForm";
import BookDetailsModal from "../components/books/BookDetailsModal";
import BookStats from "../components/books/BookStats";
import BookCard from "../components/books/BookCard";
import BookQRModal from "../components/books/BookQRModal";

import { extractErrorMessage } from "../api/axios";
import {
  getBooks,
  deleteBook,
  bulkImportBooks,
  downloadCopyLabelsPdf,
} from "../services/bookService";
import { exportBooksExcel } from "../utils/exportBooksExcel";
import { useAuth } from "../context/AuthContext";
import { getStoredUser, isAdminUser } from "../utils/roles";

const SAMPLE_CSV = `title,author,category,isbn,published_year,quantity
Clean Architecture,Robert C. Martin,Software Engineering,9780134494166,2017,4
Designing Data-Intensive Applications,Martin Kleppmann,Distributed Systems,9781449373320,2017,3`;

function Books() {
  const auth = useAuth();
  const isAdmin = isAdminUser(getStoredUser(auth?.user));
  const [books, setBooks] = useState([]);

  const [open, setOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);

  const [viewBook, setViewBook] = useState(null);
  const [viewOpen, setViewOpen] = useState(false);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("Newest");

  const [currentPage, setCurrentPage] = useState(1);
  const [view, setView] = useState("table");
  const [qrBook, setQrBook] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState(SAMPLE_CSV);
  const [importReport, setImportReport] = useState(null);
  const [importing, setImporting] = useState(false);
  const [printingLabels, setPrintingLabels] = useState(false);

  const booksPerPage = 10;

  const loadBooks = async () => {
    try {
      const res = await getBooks();
      setBooks(res.data?.data ?? res.data ?? []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchBooks = async () => {
      try {
        const res = await getBooks();
        if (!ignore) {
          setBooks(res.data?.data ?? res.data ?? []);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchBooks();

    return () => {
      ignore = true;
    };
  }, []);

  const handleDelete = async (book) => {
    const result = await Swal.fire({
      title: "Delete Book?",
      text: `Are you sure you want to delete "${book.title}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#DC2626",
      cancelButtonColor: "#475569",
    });

    if (!result.isConfirmed) return;

    try {
      await deleteBook(book.id);

      Swal.fire({
        icon: "success",
        title: "Deleted Successfully",
        timer: 1500,
        showConfirmButton: false,
      });

      loadBooks();
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Unable to delete book",
        text: extractErrorMessage(err, "Book could not be deleted."),
      });
    }
  };

  const handleExportPDF = (rows) => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("Librarium — Catalog Holdings", 14, 18);

    autoTable(doc, {
      startY: 26,
      head: [["Title", "Author", "Category", "ISBN", "Year", "Stock"]],
      body: rows.map((b) => [
        b.title || "",
        b.author || "",
        b.category || "",
        b.isbn || "—",
        b.published_year || "—",
        `${b.available ?? 0} / ${b.quantity ?? 0}`,
      ]),
    });

    doc.save(`Librarium_Catalog_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const handlePrintLabels = async () => {
    try {
      setPrintingLabels(true);
      await downloadCopyLabelsPdf({});
      toast.success("Barcode label sheet downloaded");
    } catch (err) {
      toast.error(
        extractErrorMessage(err, "Unable to generate barcode labels PDF")
      );
    } finally {
      setPrintingLabels(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setImportReport(null);
  };

  const runBulkImport = async (dryRun) => {
    const raw = importText.trim();
    if (!raw) {
      toast.error("Paste CSV or JSON catalog rows first");
      return;
    }

    try {
      setImporting(true);
      let payload = { dryRun };
      if (raw.startsWith("[") || raw.startsWith("{")) {
        const parsed = JSON.parse(raw);
        payload.rows = Array.isArray(parsed) ? parsed : parsed.rows || [];
      } else {
        payload.csv = raw;
      }

      const report = await bulkImportBooks(payload);
      setImportReport(report);

      if (!dryRun) {
        toast.success(
          `Imported ${report?.imported ?? report?.created ?? 0} catalog records`
        );
        loadBooks();
      } else {
        toast.info("Dry-run validation completed");
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Bulk import failed"));
    } finally {
      setImporting(false);
    }
  };

  const categories = [
    "All",
    ...new Set(books.map((book) => book.category).filter(Boolean)),
  ];

  const filteredBooks = books
    .filter((book) => {
      const keyword = search.toLowerCase();

      const matchesSearch =
        (book.title || "").toLowerCase().includes(keyword) ||
        (book.author || "").toLowerCase().includes(keyword) ||
        (book.category || "").toLowerCase().includes(keyword) ||
        (book.isbn && book.isbn.toLowerCase().includes(keyword));

      const matchesCategory = category === "All" || book.category === category;

      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      switch (sort) {
        case "Title A-Z":
          return (a.title || "").localeCompare(b.title || "");
        case "Title Z-A":
          return (b.title || "").localeCompare(a.title || "");
        case "Newest":
          return b.id - a.id;
        case "Oldest":
          return a.id - b.id;
        default:
          return 0;
      }
    });

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / booksPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const indexOfLastBook = safePage * booksPerPage;
  const indexOfFirstBook = indexOfLastBook - booksPerPage;
  const currentBooks = filteredBooks.slice(indexOfFirstBook, indexOfLastBook);

  return (
    <MainLayout>
      {/* Header & View Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="block font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Catalog Registry
          </span>
          <h1 className="font-head text-[clamp(1.6rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-[var(--text-primary)] mt-1">
            Catalog Holdings
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Institutional inventory registry, copy availability, barcode labels, and bulk import
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented View Toggle */}
          <div
            className="inline-flex items-center bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[4px] p-0.5 h-9"
            role="group"
            aria-label="View mode"
          >
            <button
              type="button"
              onClick={() => setView("table")}
              className={`h-full px-3 rounded-[2px] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                view === "table"
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <TbTable size={16} strokeWidth={1.6} />
              <span>Table</span>
            </button>

            <button
              type="button"
              onClick={() => setView("cards")}
              className={`h-full px-3 rounded-[2px] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                view === "cards"
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <TbLayoutGrid size={16} strokeWidth={1.6} />
              <span>Grid</span>
            </button>
          </div>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={handlePrintLabels}
                disabled={printingLabels}
                className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <TbBarcode size={16} strokeWidth={1.6} />
                <span>{printingLabels ? "Generating..." : "Barcode Labels PDF"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportReport(null);
                  setImportOpen(true);
                }}
                className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <TbUpload size={16} strokeWidth={1.6} />
                <span>Bulk Import</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => exportBooksExcel(filteredBooks)}
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <TbFileSpreadsheet size={16} strokeWidth={1.6} />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportPDF(filteredBooks)}
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <TbFileTypePdf size={16} strokeWidth={1.6} />
            <span>Export PDF</span>
          </button>

          {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBook(null);
                  setOpen(true);
                }}
                className="h-9 px-4 rounded-[12px] bg-[#171918] hover:bg-[#2A2D2B] text-[#F7F7F3] dark:bg-[#F7F7F3] dark:hover:bg-[#E5E2D9] dark:text-[#171918] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <TbPlus size={16} strokeWidth={1.6} />
                <span>Add Book</span>
              </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <BookStats books={books} />

      {/* Single h-9 Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <TbSearch
              size={16}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="text"
              placeholder="Title, Author, ISBN, Category..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by category"
            className="h-9 px-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Sort catalog"
            className="h-9 px-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          >
            <option value="Newest">Newest</option>
            <option value="Oldest">Oldest</option>
            <option value="Title A-Z">Title A-Z</option>
            <option value="Title Z-A">Title Z-A</option>
          </select>
        </div>

        <div className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
          {filteredBooks.length} {filteredBooks.length === 1 ? "record" : "records"}
        </div>
      </div>

      {/* Table or Grid */}
      {view === "table" ? (
        <BookTable
          books={currentBooks}
          onView={(book) => {
            setViewBook(book);
            setViewOpen(true);
          }}
          onEdit={
            isAdmin
              ? (book) => {
                  setSelectedBook(book);
                  setOpen(true);
                }
              : null
          }
          onDelete={isAdmin ? handleDelete : null}
          onQR={(book) => {
            setQrBook(book);
            setQrOpen(true);
          }}
        />
      ) : currentBooks.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] py-12 text-center text-[14px] text-[var(--text-muted)]">
          No catalog holdings match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {currentBooks.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              onView={(item) => {
                setViewBook(item);
                setViewOpen(true);
              }}
              onEdit={
                isAdmin
                  ? (item) => {
                      setSelectedBook(item);
                      setOpen(true);
                    }
                  : null
              }
              onDelete={isAdmin ? handleDelete : null}
              onQR={(item) => {
                setQrBook(item);
                setQrOpen(true);
              }}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between mt-6">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => setCurrentPage(safePage - 1)}
          className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <TbChevronLeft size={15} strokeWidth={1.6} />
          <span>Previous</span>
        </button>

        <span className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
          Page {safePage} of {totalPages}
        </span>

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => setCurrentPage(safePage + 1)}
          className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <span>Next</span>
          <TbChevronRight size={15} strokeWidth={1.6} />
        </button>
      </div>

      {/* Add/Edit Modal */}
      <BookModal
        open={open}
        title={selectedBook ? "Edit Book" : "Add New Book"}
        onClose={() => setOpen(false)}
      >
        <BookForm
          key={selectedBook?.id ?? "new"}
          book={selectedBook}
          onSuccess={() => {
            setOpen(false);
            loadBooks();
          }}
        />
      </BookModal>

      {/* Bulk Import Modal */}
      <BookModal
        open={importOpen}
        title="Bulk Catalog Import (CSV / JSON)"
        onClose={() => setImportOpen(false)}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="bulk-import-file"
              className="text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Upload `.csv` / `.json` or paste rows below
            </label>
            <input
              id="bulk-import-file"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={handleImportFile}
              className="text-[12px] text-[var(--text-secondary)] file:mr-2 file:h-8 file:px-2.5 file:rounded-[4px] file:border file:border-[var(--border-strong)] file:bg-[var(--bg-elevated)] file:text-[12px] file:text-[var(--text-primary)] cursor-pointer"
            />
          </div>

          <textarea
            rows={7}
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportReport(null);
            }}
            placeholder="Paste CSV with header or JSON array..."
            className="w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] p-3 font-mono text-[12px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
          />

          {importReport && (
            <div className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 space-y-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-[var(--text-primary)]">
                  Total: {importReport.total ?? 0}
                </span>
                <span className="text-[#15803D] dark:text-[#34D399]">
                  Valid/Imported: {importReport.imported ?? importReport.valid ?? 0}
                </span>
                <span className="text-[#B45309] dark:text-[#FBBF24]">
                  Skipped/Errors: {(importReport.errors || []).length}
                </span>
              </div>
              {Array.isArray(importReport.errors) &&
                importReport.errors.length > 0 && (
                  <ul className="max-h-28 overflow-y-auto space-y-1 font-mono text-[11px] text-[#B91C1C] dark:text-[#F87171]">
                    {importReport.errors.map((errItem, idx) => (
                      <li key={idx}>
                        Row {errItem.row ?? idx + 1}:{" "}
                        {errItem.reason || errItem.message || JSON.stringify(errItem)}
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          )}

          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={() => runBulkImport(true)}
              className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {importing ? "Validating..." : "Dry-Run Validate"}
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => runBulkImport(false)}
              className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {importing ? "Importing..." : "Commit Import"}
            </button>
          </div>
        </div>
      </BookModal>

      {/* View Modal */}
      <BookDetailsModal
        open={viewOpen}
        book={viewBook}
        onClose={() => setViewOpen(false)}
        onCopyAdded={loadBooks}
      />

      {/* QR Modal */}
      <BookQRModal
        open={qrOpen}
        book={qrBook}
        onClose={() => setQrOpen(false)}
      />
    </MainLayout>
  );
}

export default Books;
