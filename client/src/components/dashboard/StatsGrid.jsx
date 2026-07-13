import { CountUp } from "react-countup";
console.log("CountUp =", CountUp);
import { BookOpen, Users, BookMarked, AlertTriangle } from "lucide-react";

function StatsGrid({ dashboard }) {
  const cards = [
    {
      title: "Books",
      value: dashboard.totalBooks || 0,
      icon: <BookOpen size={32} />,
      color: "from-cyan-500 to-blue-600",
    },
    {
      title: "Members",
      value: dashboard.totalMembers || 0,
      icon: <Users size={32} />,
      color: "from-green-500 to-emerald-600",
    },
    {
      title: "Issued",
      value: dashboard.issuedBooks || 0,
      icon: <BookMarked size={32} />,
      color: "from-yellow-500 to-orange-600",
    },
    {
      title: "Overdue",
      value: dashboard.overdueBooks || 0,
      icon: <AlertTriangle size={32} />,
      color: "from-red-500 to-pink-600",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8">
      {cards.map((card, index) => (
        <div
          key={index}
          className="relative overflow-hidden rounded-2xl bg-[#111827] border border-gray-800 p-6 hover:scale-105 hover:border-cyan-500 transition-all duration-300 shadow-lg"
        >
          {/* Background Glow */}
          <div
            className={`absolute -right-8 -top-8 w-28 h-28 rounded-full bg-gradient-to-br ${card.color} opacity-20 blur-2xl`}
          />

          <div className="flex justify-between items-center">
            <div>
              <p className="text-gray-400 text-sm">{card.title}</p>

              <h2 className="text-4xl font-bold text-white mt-2">
                {card.value}
              </h2>
            </div>

            <div
              className={`p-4 rounded-xl bg-gradient-to-br ${card.color} text-white shadow-lg`}
            >
              {card.icon}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default StatsGrid;
