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
} from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";

import BookTable from "../components/books/BookTable";
import BookModal from "../components/books/BookModal";
import BookForm from "../components/books/BookForm";
import BookDetailsModal from "../components/books/BookDetailsModal";
import BookStats from "../components/books/BookStats";
import BookCard from "../components/books/BookCard";
import BookQRModal from "../components/books/BookQRModal";

import { getBooks, deleteBook } from "../services/bookService";
import { exportBooksExcel } from "../utils/exportBooksExcel";

function Books() {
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

  const booksPerPage = 10;

  const loadBooks = async () => {
    try {
      const res = await getBooks();
      setBooks(res.data);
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
          setBooks(res.data);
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

  const categories = ["All", ...new Set(books.map((book) => book.category).filter(Boolean))];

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
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Catalog Holdings
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Institutional inventory registry, copy availability, and QR tags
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
              className={`h-full px-3 rounded-[2px] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors ${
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
              className={`h-full px-3 rounded-[2px] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                view === "cards"
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <TbLayoutGrid size={16} strokeWidth={1.6} />
              <span>Grid</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => exportBooksExcel(filteredBooks)}
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <TbFileSpreadsheet size={16} strokeWidth={1.6} />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportPDF(filteredBooks)}
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <TbFileTypePdf size={16} strokeWidth={1.6} />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedBook(null);
              setOpen(true);
            }}
            className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <TbPlus size={16} strokeWidth={1.6} />
            <span>Add Book</span>
          </button>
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
          onEdit={(book) => {
            setSelectedBook(book);
            setOpen(true);
          }}
          onDelete={handleDelete}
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
              onView={(book) => {
                setViewBook(book);
                setViewOpen(true);
              }}
              onEdit={(book) => {
                setSelectedBook(book);
                setOpen(true);
              }}
              onDelete={handleDelete}
              onQR={(book) => {
                setQrBook(book);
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
          className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none transition-colors"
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
          className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none transition-colors"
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
          book={selectedBook}
          onSuccess={() => {
            setOpen(false);
            loadBooks();
          }}
        />
      </BookModal>

      {/* View Modal */}
      <BookDetailsModal
        open={viewOpen}
        book={viewBook}
        onClose={() => setViewOpen(false)}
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
