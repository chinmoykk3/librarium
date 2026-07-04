import { useEffect, useState } from "react";

import MainLayout from "../layouts/MainLayout";

import BookTable from "../components/books/BookTable";

import { getBooks } from "../services/bookService";

function Books() {
  const [books, setBooks] = useState([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    loadBooks();
  }, []);

  const loadBooks = async () => {
    const res = await getBooks();

    setBooks(res.data);
  };

  return (
    <MainLayout>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-4xl font-bold">Books</h1>

        <button
          className="
          bg-cyan-600
          px-5
          py-3
          rounded-xl
          "
        >
          + Add Book
        </button>
      </div>

      <BookTable books={books} />
    </MainLayout>
  );
}

export default Books;
