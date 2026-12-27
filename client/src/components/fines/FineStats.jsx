import {
  TbCurrencyRupee,
  TbReceipt,
  TbCircleCheck,
  TbAlertSquare,
} from "react-icons/tb";
import StatCard from "../common/StatCard";

const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

function FineStats({ fines }) {
  const totalFine = fines.reduce((sum, item) => sum + Number(item.fine || 0), 0);

  const pendingFine = fines
    .filter((item) => !item.fine_paid)
    .reduce((sum, item) => sum + Number(item.fine || 0), 0);

  const paidFine = fines
    .filter((item) => item.fine_paid)
    .reduce((sum, item) => sum + Number(item.fine || 0), 0);

  const overdueBooks = fines.filter((item) => Number(item.late_days) > 0).length;

  const cards = [
    {
      title: "Total Assessed",
      value: formatINR(totalFine),
      caption: "Cumulative fine assessments",
      icon: TbCurrencyRupee,
      variant: "dark",
    },
    {
      title: "Pending Collection",
      value: formatINR(pendingFine),
      caption: "Outstanding patron balances",
      icon: TbReceipt,
      variant: pendingFine > 0 ? "yellow" : "white",
    },
    {
      title: "Collected",
      value: formatINR(paidFine),
      caption: "Settled fine receipts",
      icon: TbCircleCheck,
      variant: "mint",
    },
    {
      title: "Overdue Loans",
      value: overdueBooks,
      caption: "Loans exceeding due date",
      icon: TbAlertSquare,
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

export default FineStats;
