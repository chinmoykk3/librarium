import { useEffect, useState } from "react";
import Swal from "sweetalert2";

import MainLayout from "../layouts/MainLayout";

import BookTable from "../components/books/BookTable";
import BookModal from "../components/books/BookModal";
import BookForm from "../components/books/BookForm";
import BookDetailsModal from "../components/books/BookDetailsModal";
import BookStats from "../components/books/BookStats";
import BookCard from "../components/books/BookCard";
import BookQRModal from "../components/books/BookQRModal";

import { getBooks, deleteBook } from "../services/bookService";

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

  useEffect(() => {
    loadBooks();
  }, []);

  const loadBooks = async () => {
    try {
      const res = await getBooks();
      setBooks(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  // ==========================
  // Delete Book
  // ==========================

  const handleDelete = async (book) => {
    const result = await Swal.fire({
      title: "Delete Book?",
      text: `Are you sure you want to delete "${book.title}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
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

  // ==========================
  // Categories
  // ==========================

  const categories = ["All", ...new Set(books.map((book) => book.category))];

  // ==========================
  // Search + Filter + Sort
  // ==========================

  const filteredBooks = books

    .filter((book) => {
      const keyword = search.toLowerCase();

      const matchesSearch =
        book.title.toLowerCase().includes(keyword) ||
        book.author.toLowerCase().includes(keyword) ||
        book.category.toLowerCase().includes(keyword) ||
        (book.isbn && book.isbn.toLowerCase().includes(keyword));

      const matchesCategory = category === "All" || book.category === category;

      return matchesSearch && matchesCategory;
    })

    .sort((a, b) => {
      switch (sort) {
        case "Title A-Z":
          return a.title.localeCompare(b.title);

        case "Title Z-A":
          return b.title.localeCompare(a.title);

        case "Newest":
          return b.id - a.id;

        case "Oldest":
          return a.id - b.id;

        default:
          return 0;
      }
    });

  // ==========================
  // Pagination
  // ==========================

  const indexOfLastBook = currentPage * booksPerPage;

  const indexOfFirstBook = indexOfLastBook - booksPerPage;

  const currentBooks = filteredBooks.slice(indexOfFirstBook, indexOfLastBook);

  const totalPages = Math.ceil(filteredBooks.length / booksPerPage);

  return (
    <MainLayout>
      {/* Title */}

      <h1 className="text-4xl font-bold text-white mb-8">Books</h1>
      <div className="flex gap-3 mb-6">
        <button
          onClick={() => setView("table")}
          className={`px-5 py-2 rounded-xl transition-all ${
            view === "table"
              ? "bg-cyan-600 text-white"
              : "bg-[#1F2937] text-gray-300 hover:bg-[#374151]"
          }`}
        >
          📋 Table View
        </button>

        <button
          onClick={() => setView("cards")}
          className={`px-5 py-2 rounded-xl transition-all ${
            view === "cards"
              ? "bg-cyan-600 text-white"
              : "bg-[#1F2937] text-gray-300 hover:bg-[#374151]"
          }`}
        >
          🗂 Card View
        </button>
      </div>

      {/* Stats */}

      <BookStats books={books} />

      {/* Toolbar */}

      <div className="flex flex-wrap gap-4 justify-between items-center mb-8">
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            placeholder="🔍 Search books..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-[#1F2937] text-white px-4 py-3 rounded-xl w-72 border border-gray-700 outline-none focus:border-cyan-500"
          />

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="bg-[#1F2937] text-white px-4 py-3 rounded-xl border border-gray-700"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="bg-[#1F2937] text-white px-4 py-3 rounded-xl border border-gray-700"
          >
            <option>Newest</option>
            <option>Oldest</option>
            <option>Title A-Z</option>
            <option>Title Z-A</option>
          </select>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => exportBooksExcel(filteredBooks)}
            className="bg-green-600 hover:bg-green-700 px-5 rounded-xl text-white"
          >
            Export Excel
          </button>

          <button className="bg-red-600 hover:bg-red-700 px-5 rounded-xl text-white">
            Export PDF
          </button>

          <button
            onClick={() => {
              setSelectedBook(null);
              setOpen(true);
            }}
            className="bg-cyan-600 hover:bg-cyan-700 px-5 rounded-xl text-white"
          >
            + Add Book
          </button>
        </div>
      </div>

      {/* Table */}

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
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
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

      <div className="flex justify-between items-center mt-8 text-white">
        <button
          disabled={currentPage === 1}
          onClick={() => setCurrentPage(currentPage - 1)}
          className="bg-gray-700 px-4 py-2 rounded disabled:opacity-50"
        >
          Previous
        </button>

        <span>
          Page {currentPage} of {totalPages}
        </span>

        <button
          disabled={currentPage === totalPages}
          onClick={() => setCurrentPage(currentPage + 1)}
          className="bg-cyan-600 px-4 py-2 rounded disabled:opacity-50"
        >
          Next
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
      <BookQRModal
        open={qrOpen}
        book={qrBook}
        onClose={() => setQrOpen(false)}
      />
    </MainLayout>
  );
}

export default Books;
