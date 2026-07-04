import { FaEdit, FaTrash } from "react-icons/fa";

function BookTable({ books, onEdit, onDelete }) {
  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden shadow-lg">
      <table className="w-full text-white">
        <thead className="bg-[#1F2937]">
          <tr>
            <th className="p-4">Cover</th>
            <th className="p-4 text-left">Title</th>
            <th className="p-4 text-left">Author</th>
            <th className="p-4 text-left">Category</th>
            <th className="p-4 text-center">Stock</th>
            <th className="p-4 text-center">Status</th>
            <th className="p-4 text-center">Actions</th>
          </tr>
        </thead>

        <tbody>
          {books.length === 0 ? (
            <tr>
              <td colSpan="7" className="text-center p-8 text-gray-400">
                No books found
              </td>
            </tr>
          ) : (
            books.map((book) => (
              <tr
                key={book.id}
                className="border-t border-gray-700 hover:bg-[#1F2937]"
              >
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
                    className="w-12 h-16 rounded object-cover"
                    onError={(e) => {
                      e.target.src =
                        "https://placehold.co/80x120?text=No+Image";
                    }}
                  />
                </td>

                <td className="p-4 font-semibold">{book.title}</td>

                <td className="p-4">{book.author}</td>

                <td className="p-4">{book.category}</td>

                <td className="p-4 text-center">
                  {book.available}/{book.quantity}
                </td>

                <td className="p-4 text-center">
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

                <td className="p-4">
                  <div className="flex justify-center gap-3">
                    <button
                      onClick={() => onEdit(book)}
                      className="bg-yellow-500 hover:bg-yellow-600 p-2 rounded"
                    >
                      <FaEdit />
                    </button>

                    <button
                      onClick={() => onDelete(book)}
                      className="bg-red-600 hover:bg-red-700 p-2 rounded"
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
