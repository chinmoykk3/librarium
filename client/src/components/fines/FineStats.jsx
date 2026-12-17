import {
  TbCurrencyRupee,
  TbReceipt,
  TbCircleCheck,
  TbAlertSquare,
} from "react-icons/tb";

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
      overdueAccent: false,
    },
    {
      title: "Pending Collection",
      value: formatINR(pendingFine),
      caption: "Outstanding patron balances",
      icon: TbReceipt,
      overdueAccent: false,
    },
    {
      title: "Collected",
      value: formatINR(paidFine),
      caption: "Settled fine receipts",
      icon: TbCircleCheck,
      overdueAccent: false,
    },
    {
      title: "Overdue Loans",
      value: overdueBooks.toLocaleString("en-IN"),
      caption: "Loans exceeding due date",
      icon: TbAlertSquare,
      overdueAccent: true,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.title}
            className={`bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 ${
              card.overdueAccent ? "border-l-2 border-l-[#DC2626]" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                {card.title}
              </span>
              <Icon
                size={18}
                strokeWidth={1.6}
                className={
                  card.overdueAccent
                    ? "text-[#B91C1C] dark:text-[#F87171] shrink-0"
                    : "text-[var(--text-secondary)] shrink-0"
                }
              />
            </div>

            <div className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)] mt-2">
              {card.value}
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

export default FineStats;
