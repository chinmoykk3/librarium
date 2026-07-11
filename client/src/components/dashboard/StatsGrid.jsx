import {
  FaBook,
  FaUsers,
  FaExchangeAlt,
  FaExclamationTriangle,
} from "react-icons/fa";

function StatCard({ title, value, icon, color, subtitle }) {
  const Icon = icon;

  return (
    <div
      className={`bg-[#111827] rounded-2xl p-6 border-l-4 ${color}
      shadow-lg hover:shadow-cyan-500/20 hover:-translate-y-1
      transition-all duration-300`}
    >
      <div className="flex justify-between items-start">
        <div>
          <p className="text-gray-400 text-sm">{title}</p>

          <h2 className="text-4xl font-bold text-white mt-2">{value}</h2>

          <p className="text-xs text-gray-500 mt-2">{subtitle}</p>
        </div>

        <div
          className={`w-14 h-14 rounded-xl flex items-center justify-center ${color.replace(
            "border-l-",
            "bg-",
          )}/20`}
        >
          <Icon className="text-2xl text-white" />
        </div>
      </div>
    </div>
  );
}

function StatsGrid({ dashboard }) {
  const stats = [
    {
      title: "Books",
      value: dashboard.totalBooks,
      icon: FaBook,
      color: "border-l-cyan-500",
      subtitle: "Library Collection",
    },
    {
      title: "Members",
      value: dashboard.totalMembers,
      icon: FaUsers,
      color: "border-l-green-500",
      subtitle: "Registered Users",
    },
    {
      title: "Issued",
      value: dashboard.issuedBooks,
      icon: FaExchangeAlt,
      color: "border-l-yellow-500",
      subtitle: "Currently Borrowed",
    },
    {
      title: "Overdue",
      value: dashboard.overdueBooks,
      icon: FaExclamationTriangle,
      color: "border-l-red-500",
      subtitle: "Needs Attention",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8">
      {stats.map((item) => (
        <StatCard
          key={item.title}
          title={item.title}
          value={item.value}
          icon={item.icon}
          color={item.color}
          subtitle={item.subtitle}
        />
      ))}
    </div>
  );
}

export default StatsGrid;
