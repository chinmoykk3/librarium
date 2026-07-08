function BookDetailsModal({ open, book, onClose }) {
  if (!open || !book) return null;

  return (
    <div className="fixed inset-0 bg-black/70 flex justify-center items-center z-50">
      <div className="bg-[#111827] w-[700px] rounded-2xl p-8 relative">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 text-3xl text-gray-400 hover:text-white"
        >
          ×
        </button>

        <div className="flex gap-8">
          <img
            src={
              book.image
                ? book.image.startsWith("http")
                  ? book.image
                  : `http://localhost:5000/uploads/${book.image}`
                : "https://placehold.co/300x450?text=No+Image"
            }
            alt={book.title}
            className="w-52 h-72 object-cover rounded-xl shadow-lg"
            onError={(e) => {
              e.target.src = "https://placehold.co/300x450?text=No+Image";
            }}
          />

          <div className="flex-1">
            <h1 className="text-4xl font-bold text-white">{book.title}</h1>

            <p className="text-cyan-400 mt-2 text-xl">{book.author}</p>

            <div className="grid grid-cols-2 gap-4 mt-8">
              <div>
                <h3 className="text-gray-400">Category</h3>
                <p className="text-white">{book.category}</p>
              </div>

              <div>
                <h3 className="text-gray-400">ISBN</h3>
                <p className="text-white">{book.isbn}</p>
              </div>

              <div>
                <h3 className="text-gray-400">Published Year</h3>
                <p className="text-white">{book.published_year}</p>
              </div>

              <div>
                <h3 className="text-gray-400">Quantity</h3>
                <p className="text-white">{book.quantity}</p>
              </div>

              <div>
                <h3 className="text-gray-400">Available</h3>
                <p className="text-green-400 font-bold">{book.available}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BookDetailsModal;
