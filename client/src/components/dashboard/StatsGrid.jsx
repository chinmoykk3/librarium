import {
  TbAlertSquare,
  TbArrowsExchange,
  TbBook2,
  TbUsers,
} from "react-icons/tb";

function StatsGrid({ dashboard = {}, isAdmin = true }) {
  const overdueCount = Number(dashboard.overdueBooks || 0);

  const cards = [
    {
      title: "Total Holdings",
      value: Number(dashboard.totalBooks || 0),
      icon: TbBook2,
      caption: "Cataloged library volumes",
      variant: "dark",
    },
    {
      title: isAdmin ? "Active Borrowings" : "My Active Loans",
      value: Number(dashboard.issuedBooks || 0),
      icon: TbArrowsExchange,
      caption: isAdmin ? "Volumes currently on loan" : "Books checked out to you",
      variant: "white",
    },
    ...(isAdmin
      ? [
          {
            title: "Registered Members",
            value: Number(dashboard.totalMembers || 0),
            icon: TbUsers,
            caption: "Active institutional patrons",
            variant: "mint",
          },
        ]
      : [
          {
            title: "Reading Activity",
            value: (dashboard.dailyActivity || []).reduce(
              (acc, item) => acc + Number(item?.count || 0),
              0
            ),
            icon: TbBook2,
            caption: "Checkouts recorded past 12 mo.",
            variant: "mint",
          },
        ]),
    {
      title: "Overdue Returns",
      value: overdueCount,
      icon: TbAlertSquare,
      caption:
        overdueCount > 0
          ? "Past due date · action required"
          : "All active loans within schedule",
      variant: overdueCount > 0 ? "yellow" : "white",
    },
  ];

  const getVariantClasses = (variant) => {
    switch (variant) {
      case "dark":
        return {
          card: "bg-[#171918] text-[#F7F7F3] border-[#171918] dark:bg-[#141A22] dark:border-[#2B3544]",
          label: "text-[#D0EBDD]/80",
          value: "text-[#FFFFFF]",
          caption: "border-white/15 text-[#E5E2D9]/80",
          icon: "text-[#D0EBDD]",
        };
      case "mint":
        return {
          card: "bg-[#D0EBDD] text-[#171918] border-[#B6DEC9] dark:bg-[#122C20] dark:text-[#D0EBDD] dark:border-[#1E4D36]",
          label: "text-[#171918]/75 dark:text-[#8CCBA6]",
          value: "text-[#171918] dark:text-[#FFFFFF]",
          caption: "border-[#171918]/15 dark:border-white/10 text-[#171918]/80 dark:text-[#D0EBDD]/80",
          icon: "text-[#168344] dark:text-[#4BA774]",
        };
      case "yellow":
        return {
          card: "bg-[#F1DE56] text-[#171918] border-[#DFC93B] dark:bg-[#31290C] dark:text-[#F1DE56] dark:border-[#5C4C14]",
          label: "text-[#171918]/80 dark:text-[#F1DE56]/85",
          value: "text-[#171918] dark:text-[#FFF8C2]",
          caption: "border-[#171918]/15 dark:border-[#F1DE56]/20 text-[#171918]/85 dark:text-[#F1DE56]/85",
          icon: "text-[#B87919] dark:text-[#F1DE56]",
        };
      default:
        return {
          card: "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)]",
          label: "text-[var(--text-muted)]",
          value: "text-[var(--text-primary)]",
          caption: "border-[var(--border-hairline)] text-[var(--text-secondary)]",
          icon: "text-[#168344] dark:text-[#4BA774]",
        };
    }
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
      {cards.map((card) => {
        const Icon = card.icon;
        const styles = getVariantClasses(card.variant);

        return (
          <div
            key={card.title}
            className={`rounded-[20px] border p-6 sm:p-7 shadow-[var(--shadow-editorial)] transition-colors ${styles.card}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-mono text-[12px] leading-[16px] font-medium uppercase tracking-[0.12em] ${styles.label}`}
              >
                {card.title}
              </span>
              <Icon size={18} strokeWidth={1.6} className={`${styles.icon} shrink-0`} />
            </div>

            <div
              className={`mt-4 font-head text-[clamp(2.25rem,4vw,3.125rem)] leading-[1.05] font-bold tracking-[-0.03em] tabular-nums ${styles.value}`}
            >
              {card.value.toLocaleString("en-IN")}
            </div>

            <div className={`mt-4 pt-3 border-t text-[12px] leading-[16px] ${styles.caption}`}>
              {card.caption}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default StatsGrid;
