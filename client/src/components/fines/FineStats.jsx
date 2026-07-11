function FineStats({ fines }) {
  const totalFine = fines.reduce((sum, item) => sum + Number(item.fine), 0);

  const pendingFine = fines
    .filter((item) => !item.fine_paid)
    .reduce((sum, item) => sum + Number(item.fine), 0);

  const paidFine = fines
    .filter((item) => item.fine_paid)
    .reduce((sum, item) => sum + Number(item.fine), 0);

  const overdueBooks = fines.filter((item) => item.late_days > 0).length;

  const cards = [
    {
      title: "Total Fine",
      value: `₹${totalFine}`,
      color: "text-cyan-400",
    },
    {
      title: "Pending",
      value: `₹${pendingFine}`,
      color: "text-red-400",
    },
    {
      title: "Paid",
      value: `₹${paidFine}`,
      color: "text-green-400",
    },
    {
      title: "Overdue",
      value: overdueBooks,
      color: "text-yellow-400",
    },
  ];

  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-5 mb-8">
      {cards.map((card) => (
        <div
          key={card.title}
          className="bg-[#111827] rounded-2xl p-6 shadow-lg"
        >
          <p className="text-gray-400">{card.title}</p>

          <h2 className={`text-4xl font-bold mt-2 ${card.color}`}>
            {card.value}
          </h2>
        </div>
      ))}
    </div>
  );
}

export default FineStats;
