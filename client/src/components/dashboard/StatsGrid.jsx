import {
  TbAlertSquare,
  TbArrowsExchange,
  TbBook2,
  TbUsers,
} from "react-icons/tb";

function StatsGrid({ dashboard = {} }) {
  const overdueCount = Number(dashboard.overdueBooks || 0);

  const cards = [
    {
      title: "Total Holdings",
      value: Number(dashboard.totalBooks || 0),
      icon: TbBook2,
      caption: "Cataloged library volumes",
      isOverdue: false,
    },
    {
      title: "Registered Members",
      value: Number(dashboard.totalMembers || 0),
      icon: TbUsers,
      caption: "Active patron accounts",
      isOverdue: false,
    },
    {
      title: "Active Borrowings",
      value: Number(dashboard.issuedBooks || 0),
      icon: TbArrowsExchange,
      caption: "Volumes currently on loan",
      isOverdue: false,
    },
    {
      title: "Overdue Returns",
      value: overdueCount,
      icon: TbAlertSquare,
      caption:
        overdueCount > 0
          ? "Past due date · requires follow-up"
          : "All active loans within schedule",
      isOverdue: true,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <div
            key={card.title}
            className={`bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 transition-colors ${
              card.isOverdue
                ? "border-l-2 border-l-[#B91C1C] dark:border-l-[#DC2626]"
                : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                {card.title}
              </span>
              <Icon
                size={18}
                strokeWidth={1.6}
                className={
                  card.isOverdue && overdueCount > 0
                    ? "text-[#B91C1C] dark:text-[#F87171] shrink-0"
                    : "text-[var(--text-secondary)] shrink-0"
                }
              />
            </div>

            <div className="mt-3 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
              {card.value.toLocaleString("en-IN")}
            </div>

            <div className="mt-3 pt-2.5 border-t border-[var(--border-hairline)] text-[12px] leading-[16px] text-[var(--text-secondary)]">
              {card.caption}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default StatsGrid;
