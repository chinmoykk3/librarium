function BookTable({ books, onEdit }) {
  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden shadow-lg">
      <table className="w-full text-white">
        <thead className="bg-[#1F2937]">
          <tr>
            <th className="p-4 text-left">Title</th>
            <th className="p-4 text-left">Author</th>
            <th className="p-4 text-left">Category</th>
            <th className="p-4 text-center">Quantity</th>
            <th className="p-4 text-center">Available</th>
            <th className="p-4 text-center">Actions</th>
          </tr>
        </thead>

        <tbody>
          {books.length === 0 ? (
            <tr>
              <td colSpan="6" className="text-center p-8 text-gray-400">
                No books found
              </td>
            </tr>
          ) : (
            books.map((book) => (
              <tr
                key={book.id}
                className="border-t border-gray-700 hover:bg-[#1F2937]"
              >
                <td className="p-4">{book.title}</td>

                <td className="p-4">{book.author}</td>

                <td className="p-4">{book.category}</td>

                <td className="p-4 text-center">{book.quantity}</td>

                <td className="p-4 text-center">{book.available}</td>

                <td className="p-4 text-center space-x-2">
                  <button
                    onClick={() => onEdit(book)}
                    className="bg-yellow-500 hover:bg-yellow-600 px-3 py-1 rounded text-white"
                  >
                    Edit
                  </button>

                  <button className="bg-red-600 px-3 py-1 rounded">
                    Delete
                  </button>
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
