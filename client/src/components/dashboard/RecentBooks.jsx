import Card from "../common/Card";

function RecentBooks({ books = [] }) {
  return (
    <Card>
      <h2 className="text-2xl font-bold text-white mb-5">Recent Books</h2>

      {books.length === 0 ? (
        <p className="text-gray-400">No books found.</p>
      ) : (
        <div className="space-y-4">
          {books.map((book, index) => (
            <div
              key={index}
              className="flex justify-between border-b border-gray-700 pb-3"
            >
              <div>
                <h3 className="text-white font-semibold">{book.title}</h3>

                <p className="text-gray-400 text-sm">{book.author}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default RecentBooks;
