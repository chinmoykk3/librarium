import { useEffect, useState } from "react";

import MainLayout from "../layouts/MainLayout";

import BookTable from "../components/books/BookTable";
import BookModal from "../components/books/BookModal";
import BookForm from "../components/books/BookForm";

import { getBooks } from "../services/bookService";

function Books() {
  const [books, setBooks] = useState([]);
  const [open, setOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);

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

  return (
    <MainLayout>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-4xl font-bold text-white">Books</h1>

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

      <BookTable
        books={books}
        onEdit={(book) => {
          setSelectedBook(book);
          setOpen(true);
        }}
      />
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
