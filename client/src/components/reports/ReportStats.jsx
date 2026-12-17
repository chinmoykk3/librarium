import {
  TbAlertSquare,
  TbArrowsExchange,
  TbBook2,
  TbCategory,
  TbCheck,
  TbUsers,
} from "react-icons/tb";

function ReportStats({ reports = {} }) {
  const overdueCount = Number(reports.overdueBooks || 0);

  const items = [
    {
      title: "Total Books",
      value: Number(reports.totalBooks || 0),
      icon: TbBook2,
      caption: "Catalog holdings",
      isOverdue: false,
    },
    {
      title: "Members",
      value: Number(reports.totalMembers || 0),
      icon: TbUsers,
      caption: "Enrolled patrons",
      isOverdue: false,
    },
    {
      title: "Issued",
      value: Number(reports.issuedBooks || 0),
      icon: TbArrowsExchange,
      caption: "Active loans",
      isOverdue: false,
    },
    {
      title: "Returned",
      value: Number(reports.returnedBooks || 0),
      icon: TbCheck,
      caption: "Completed loans",
      isOverdue: false,
    },
    {
      title: "Overdue",
      value: overdueCount,
      icon: TbAlertSquare,
      caption: "Past due window",
      isOverdue: true,
    },
    {
      title: "Categories",
      value: Number(reports.totalCategories || 0),
      icon: TbCategory,
      caption: "Subject classes",
      isOverdue: false,
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
      {items.map((item) => {
        const Icon = item.icon;

        return (
          <div
            key={item.title}
            className={`bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 print:bg-white print:border-[#0F172A] print:rounded-none ${
              item.isOverdue
                ? "border-l-2 border-l-[#B91C1C] dark:border-l-[#DC2626]"
                : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#475569]">
                {item.title}
              </span>
              <Icon
                size={18}
                strokeWidth={1.6}
                className={
                  item.isOverdue && overdueCount > 0
                    ? "text-[#B91C1C] dark:text-[#F87171] shrink-0"
                    : "text-[var(--text-secondary)] shrink-0"
                }
              />
            </div>

            <div className="mt-2.5 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)] print:text-[#0F172A]">
              {item.value.toLocaleString("en-IN")}
            </div>

            <div className="mt-2.5 pt-2 border-t border-[var(--border-hairline)] text-[12px] leading-[16px] text-[var(--text-secondary)] print:border-[#CBD5E1] print:text-[#475569]">
              {item.caption}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default ReportStats;
