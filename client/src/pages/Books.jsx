import { useEffect, useState } from "react";

import MainLayout from "../layouts/MainLayout";

import BookTable from "../components/books/BookTable";
import BookModal from "../components/books/BookModal";
import BookForm from "../components/books/BookForm";
// eslint-disable-next-line no-unused-vars
import Swal from "sweetalert2";
// eslint-disable-next-line no-unused-vars
import { getBooks, deleteBook } from "../services/bookService";

function Books() {
  const [books, setBooks] = useState([]);
  const [open, setOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const booksPerPage = 10;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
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

      await Swal.fire({
        icon: "success",
        title: "Deleted!",
        text: "Book deleted successfully.",
        timer: 1500,
        showConfirmButton: false,
      });

      loadBooks();
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Unable to delete book.",
      });
    }
  };
  const filteredBooks = books.filter((book) => {
    const keyword = search.toLowerCase();

    return (
      book.title.toLowerCase().includes(keyword) ||
      book.author.toLowerCase().includes(keyword) ||
      book.category.toLowerCase().includes(keyword) ||
      (book.isbn && book.isbn.toLowerCase().includes(keyword))
    );
  });
  const indexOfLastBook = currentPage * booksPerPage;
  const indexOfFirstBook = indexOfLastBook - booksPerPage;

  const currentBooks = filteredBooks.slice(indexOfFirstBook, indexOfLastBook);

  const totalPages = Math.ceil(filteredBooks.length / booksPerPage);
  return (
    <MainLayout>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-4xl font-bold text-white">Books</h1>

        <div className="flex gap-4">
          <input
            type="text"
            placeholder="🔍 Search books..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-[#1F2937] text-white px-4 py-3 rounded-xl w-72 border border-gray-700 focus:border-cyan-500 outline-none"
          />

          <button
            onClick={() => {
              setSelectedBook(null);
              setOpen(true);
            }}
            className="bg-cyan-600 hover:bg-cyan-700 px-5 py-3 rounded-xl text-white"
          >
            + Add Book
          </button>
        </div>
      </div>

      <BookTable
        books={currentBooks}
        onEdit={(book) => {
          setSelectedBook(book);
          setOpen(true);
        }}
        onDelete={handleDelete}
      />
      <div className="flex justify-between items-center mt-6 text-white">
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
    </MainLayout>
  );
}

export default Books;
