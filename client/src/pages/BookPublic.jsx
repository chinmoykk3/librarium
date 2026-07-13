import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../services/api";

function BookPublic() {
  const { id } = useParams();

  const [book, setBook] = useState(null);

  useEffect(() => {
    loadBook();
  }, []);

  const loadBook = async () => {
    try {
      const res = await api.get(`/books/${id}`);
      setBook(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  if (!book) {
    return (
      <div className="min-h-screen bg-slate-900 flex justify-center items-center text-white">
        Loading...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 flex justify-center items-center p-8">
      <div className="bg-[#111827] rounded-3xl p-8 max-w-4xl w-full shadow-2xl">
        <div className="grid md:grid-cols-2 gap-10">
          <img
            src={
              book.image
                ? `http://localhost:5000/uploads/${book.image}`
                : "https://placehold.co/400x600?text=No+Cover"
            }
            alt={book.title}
            className="rounded-2xl h-[500px] object-cover w-full"
          />

          <div>
            <h1 className="text-5xl font-bold text-white">{book.title}</h1>

            <h2 className="text-cyan-400 mt-3 text-2xl">{book.author}</h2>

            <div className="mt-8 space-y-4">
              <p className="text-gray-300">
                <b>Category:</b> {book.category}
              </p>

              <p className="text-gray-300">
                <b>ISBN:</b> {book.isbn}
              </p>

              <p className="text-gray-300">
                <b>Published:</b> {book.published_year}
              </p>

              <p className="text-gray-300">
                <b>Available:</b> {book.available}
              </p>
            </div>

            <div className="mt-10">
              {book.available > 0 ? (
                <span className="bg-green-600 px-5 py-2 rounded-full text-white">
                  Available
                </span>
              ) : (
                <span className="bg-red-600 px-5 py-2 rounded-full text-white">
                  Out of Stock
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BookPublic;
