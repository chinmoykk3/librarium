import { FaEdit, FaTrash } from "react-icons/fa";

function BookTable({ books, onEdit, onDelete }) {
  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden">
      <table className="w-full">
        <thead className="bg-cyan-600">
          <tr>
            <th className="p-4 text-left">Image</th>

            <th className="p-4 text-left">Title</th>

            <th className="p-4 text-left">Author</th>

            <th className="p-4 text-left">Category</th>

            <th className="p-4 text-left">Available</th>

            <th className="p-4 text-center">Action</th>
          </tr>
        </thead>

        <tbody>
          {books.map((book) => (
            <tr key={book.id} className="border-b border-gray-700">
              <td className="p-4">
                <img
                  src={`http://localhost:5000/uploads/${book.image}`}
                  alt=""
                  className="w-16 h-20 object-cover rounded"
                />
              </td>

              <td className="p-4">{book.title}</td>

              <td className="p-4">{book.author}</td>

              <td className="p-4">{book.category}</td>

              <td className="p-4">{book.available}</td>

              <td className="p-4">
                <div className="flex gap-3 justify-center">
                  <button
                    onClick={() => onEdit(book)}
                    className="text-cyan-400"
                  >
                    <FaEdit />
                  </button>

                  <button
                    onClick={() => onDelete(book.id)}
                    className="text-red-500"
                  >
                    <FaTrash />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default BookTable;
