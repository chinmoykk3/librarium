import {
  TbAlertSquare,
  TbArrowsExchange,
  TbBook2,
  TbUsers,
} from "react-icons/tb";
import StatCard from "../common/StatCard";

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
      caption: isAdmin
        ? "Volumes currently on loan"
        : "Books checked out to you",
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

export default StatsGrid;
