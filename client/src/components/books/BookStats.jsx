import {
  TbBook2,
  TbCircleCheck,
  TbArrowsExchange,
  TbCategory,
} from "react-icons/tb";

function BookStats({ books }) {
  const totalBooks = books.length;

  const availableBooks = books.reduce(
    (sum, book) => sum + Number(book.available || 0),
    0
  );

  const issuedBooks = books.reduce(
    (sum, book) =>
      sum + Math.max(0, Number(book.quantity || 0) - Number(book.available || 0)),
    0
  );

  const categories = new Set(books.map((book) => book.category).filter(Boolean)).size;

  const cards = [
    {
      title: "Total Holdings",
      value: totalBooks,
      caption: "Catalog title records",
      icon: TbBook2,
    },
    {
      title: "Available Copies",
      value: availableBooks,
      caption: "Ready for circulation",
      icon: TbCircleCheck,
    },
    {
      title: "Issued Volumes",
      value: issuedBooks,
      caption: "Currently checked out",
      icon: TbArrowsExchange,
    },
    {
      title: "Categories",
      value: categories,
      caption: "Active subject classifications",
      icon: TbCategory,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.title}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                {card.title}
              </span>
              <Icon
                size={18}
                strokeWidth={1.6}
                className="text-[var(--text-secondary)] shrink-0"
              />
            </div>

            <div className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)] mt-2">
              {card.value.toLocaleString("en-IN")}
            </div>

            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              {card.caption}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export default BookStats;
