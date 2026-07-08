import { FaEdit, FaTrash, FaEye } from "react-icons/fa";

function BookTable({ books, onEdit, onDelete, onView }) {
  return (
    <div className="bg-[#111827] rounded-2xl shadow-xl overflow-hidden border border-gray-800">
      <table className="w-full text-white">
        <thead className="bg-[#1F2937]">
          <tr>
            <th className="p-4">Cover</th>
            <th className="p-4 text-left">Book Details</th>
            <th className="p-4 text-left">Category</th>
            <th className="p-4 text-center">ISBN</th>
            <th className="p-4 text-center">Year</th>
            <th className="p-4 text-center">Stock</th>
            <th className="p-4 text-center">Status</th>
            <th className="p-4 text-center">Actions</th>
          </tr>
        </thead>

        <tbody>
          {books.length === 0 ? (
            <tr>
              <td colSpan="8" className="text-center py-12 text-gray-400">
                No Books Found
              </td>
            </tr>
          ) : (
            books.map((book) => (
              <tr
                key={book.id}
                className="border-t border-gray-700 hover:bg-[#1F2937] transition-all duration-300"
              >
                {/* Cover */}
                <td className="p-4">
                  <img
                    src={
                      book.image
                        ? book.image.startsWith("http")
                          ? book.image
                          : `http://localhost:5000/uploads/${book.image}`
                        : "https://placehold.co/80x120?text=No+Image"
                    }
                    alt={book.title}
                    className="w-16 h-20 object-cover rounded-lg shadow-md"
                    onError={(e) => {
                      e.target.src =
                        "https://placehold.co/80x120?text=No+Image";
                    }}
                  />
                </td>

                {/* Book Details */}
                <td className="p-4">
                  <h3 className="font-bold text-lg">{book.title}</h3>

                  <p className="text-gray-400 text-sm mt-1">{book.author}</p>
                </td>

                {/* Category */}
                <td className="p-4">
                  <span className="bg-cyan-700 px-3 py-1 rounded-full text-sm">
                    {book.category}
                  </span>
                </td>

                {/* ISBN */}
                <td className="text-center">{book.isbn || "-"}</td>

                {/* Year */}
                <td className="text-center">{book.published_year || "-"}</td>

                {/* Stock */}
                <td className="text-center font-semibold">
                  {book.available} / {book.quantity}
                </td>

                {/* Status */}
                <td className="text-center">
                  {book.available > 0 ? (
                    <span className="bg-green-600 px-3 py-1 rounded-full text-sm">
                      Available
                    </span>
                  ) : (
                    <span className="bg-red-600 px-3 py-1 rounded-full text-sm">
                      Out of Stock
                    </span>
                  )}
                </td>

                {/* Actions */}
                <td>
                  <div className="flex justify-center gap-2">
                    <button
                      onClick={() => onView && onView(book)}
                      className="bg-blue-600 hover:bg-blue-700 p-2 rounded-lg transition"
                    >
                      <FaEye />
                    </button>

                    <button
                      onClick={() => onEdit(book)}
                      className="bg-yellow-500 hover:bg-yellow-600 p-2 rounded-lg transition"
                    >
                      <FaEdit />
                    </button>

                    <button
                      onClick={() => onDelete(book)}
                      className="bg-red-600 hover:bg-red-700 p-2 rounded-lg transition"
                    >
                      <FaTrash />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default BookTable;
