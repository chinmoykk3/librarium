function BookStats({ books }) {
  const totalBooks = books.length;

  const availableBooks = books.reduce(
    (sum, book) => sum + Number(book.available),
    0,
  );

  const issuedBooks = books.reduce(
    (sum, book) => sum + (Number(book.quantity) - Number(book.available)),
    0,
  );

  const categories = new Set(books.map((book) => book.category)).size;

  const cards = [
    {
      title: "Total Books",
      value: totalBooks,
      color: "text-cyan-400",
    },
    {
      title: "Available",
      value: availableBooks,
      color: "text-green-400",
    },
    {
      title: "Issued",
      value: issuedBooks,
      color: "text-yellow-400",
    },
    {
      title: "Categories",
      value: categories,
      color: "text-pink-400",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 mb-8">
      {cards.map((card) => (
        <div
          key={card.title}
          className="bg-[#111827] rounded-2xl p-6 shadow-lg border border-gray-800"
        >
          <p className="text-gray-400">{card.title}</p>

          <h1 className={`text-4xl font-bold mt-2 ${card.color}`}>
            {card.value}
          </h1>
        </div>
      ))}
    </div>
  );
}

export default BookStats;
