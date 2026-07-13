import { Edit, Trash2, Eye, QrCode } from "lucide-react";

function BookCard({ book, onView, onEdit, onDelete, onQR }) {
  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden shadow-lg hover:shadow-cyan-500/20 transition-all duration-300 border border-gray-800 hover:-translate-y-1">
      <img
        src={
          book.image
            ? `http://localhost:5000/uploads/${book.image}`
            : "https://placehold.co/300x420?text=No+Cover"
        }
        alt={book.title}
        className="w-full h-72 object-cover"
      />

      <div className="p-5">
        <h2 className="text-xl font-bold text-white line-clamp-1">
          {book.title}
        </h2>

        <p className="text-gray-400 mt-1">{book.author}</p>

        <div className="mt-4 space-y-2 text-sm">
          <p className="text-cyan-400">📚 {book.category}</p>

          <p className="text-gray-400">ISBN: {book.isbn}</p>

          <p className="text-green-400 font-semibold">
            Available: {book.available}
          </p>
        </div>

        {/* Action Buttons */}

        <div className="grid grid-cols-4 gap-3 mt-6">
          <button
            onClick={() => onView(book)}
            className="bg-cyan-600 hover:bg-cyan-700 p-2 rounded-xl transition"
            title="View"
          >
            <Eye size={18} color="white" />
          </button>

          <button
            onClick={() => onEdit(book)}
            className="bg-yellow-500 hover:bg-yellow-600 p-2 rounded-xl transition"
            title="Edit"
          >
            <Edit size={18} color="white" />
          </button>

          <button
            onClick={() => onDelete(book)}
            className="bg-red-600 hover:bg-red-700 p-2 rounded-xl transition"
            title="Delete"
          >
            <Trash2 size={18} color="white" />
          </button>

          <button
            onClick={() => onQR(book)}
            className="bg-purple-600 hover:bg-purple-700 p-2 rounded-xl transition"
            title="QR Code"
          >
            <QrCode size={18} color="white" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default BookCard;
