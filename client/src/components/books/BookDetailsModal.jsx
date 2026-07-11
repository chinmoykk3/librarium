import {
  X,
  BookOpen,
  User,
  Calendar,
  Hash,
  Layers,
  CheckCircle,
} from "lucide-react";

function BookDetailsModal({ open, book, onClose }) {
  if (!open || !book) return null;

  const image =
    book.image && !book.image.startsWith("http")
      ? `http://localhost:5000/uploads/${book.image}`
      : book.image || "https://placehold.co/400x600?text=No+Cover";

  const available = Number(book.available);

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center z-50 p-4">
      <div className="relative bg-[#111827] rounded-3xl shadow-2xl max-w-5xl w-full overflow-hidden">
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-gray-400 hover:text-white transition"
        >
          <X size={28} />
        </button>

        <div className="grid md:grid-cols-2">
          {/* Left Side */}
          <div className="bg-[#0F172A] flex items-center justify-center p-10">
            <img
              src={image}
              alt={book.title}
              onError={(e) => {
                e.target.src = "https://placehold.co/400x600?text=No+Cover";
              }}
              className="w-72 h-[420px] object-cover rounded-2xl shadow-xl"
            />
          </div>

          {/* Right Side */}
          <div className="p-10">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-4xl font-bold text-white">{book.title}</h1>

                <p className="text-cyan-400 mt-2 text-lg">{book.author}</p>
              </div>

              <span
                className={`px-4 py-2 rounded-full text-sm font-semibold ${
                  available > 0
                    ? "bg-green-500/20 text-green-400"
                    : "bg-red-500/20 text-red-400"
                }`}
              >
                {available > 0 ? "Available" : "Out of Stock"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-6 mt-10">
              <div className="bg-[#1F2937] rounded-xl p-4">
                <BookOpen className="text-cyan-400 mb-2" />
                <p className="text-gray-400 text-sm">Category</p>
                <h3 className="text-white font-semibold">{book.category}</h3>
              </div>

              <div className="bg-[#1F2937] rounded-xl p-4">
                <Hash className="text-cyan-400 mb-2" />
                <p className="text-gray-400 text-sm">ISBN</p>
                <h3 className="text-white font-semibold">{book.isbn}</h3>
              </div>

              <div className="bg-[#1F2937] rounded-xl p-4">
                <Calendar className="text-cyan-400 mb-2" />
                <p className="text-gray-400 text-sm">Published</p>
                <h3 className="text-white font-semibold">
                  {book.published_year}
                </h3>
              </div>

              <div className="bg-[#1F2937] rounded-xl p-4">
                <Layers className="text-cyan-400 mb-2" />
                <p className="text-gray-400 text-sm">Quantity</p>
                <h3 className="text-white font-semibold">{book.quantity}</h3>
              </div>
            </div>

            <div className="mt-8 bg-[#1F2937] rounded-xl p-5 flex justify-between">
              <div>
                <p className="text-gray-400 text-sm">Available Copies</p>

                <h2 className="text-3xl text-green-400 font-bold">
                  {book.available}
                </h2>
              </div>

              <div className="flex items-center">
                <CheckCircle
                  className={`${
                    available > 0 ? "text-green-400" : "text-red-400"
                  }`}
                  size={45}
                />
              </div>
            </div>

            <button
              onClick={onClose}
              className="mt-10 w-full bg-cyan-600 hover:bg-cyan-700 py-3 rounded-xl text-white font-semibold transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BookDetailsModal;
