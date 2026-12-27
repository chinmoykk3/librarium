import {
  TbBook2,
  TbCircleCheck,
  TbArrowsExchange,
  TbCategory,
} from "react-icons/tb";
import StatCard from "../common/StatCard";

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
      variant: "dark",
    },
    {
      title: "Available Copies",
      value: availableBooks,
      caption: "Ready for circulation",
      icon: TbCircleCheck,
      variant: "mint",
    },
    {
      title: "Issued Volumes",
      value: issuedBooks,
      caption: "Currently checked out",
      icon: TbArrowsExchange,
      variant: "white",
    },
    {
      title: "Categories",
      value: categories,
      caption: "Active subject classifications",
      icon: TbCategory,
      variant: "white",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
      {cards.map((card) => (
        <StatCard
          key={card.title}
          title={card.title}
          value={card.value}
          caption={card.caption}
          icon={card.icon}
          variant={card.variant}
        />
      ))}
    </div>
  );
}

export default BookStats;
