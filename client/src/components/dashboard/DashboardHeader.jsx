import { CalendarDays } from "lucide-react";

function DashboardHeader() {
  const hour = new Date().getHours();

  let greeting = "Good Evening";

  if (hour < 12) greeting = "Good Morning";
  else if (hour < 17) greeting = "Good Afternoon";

  return (
    <div className="flex justify-between items-center mb-8">
      <div>
        <h1 className="text-4xl font-bold text-white">{greeting} 👋</h1>

        <p className="text-gray-400 mt-2">Welcome back to Librarium</p>
      </div>

      <div className="flex items-center gap-3 bg-[#111827] px-5 py-3 rounded-xl">
        <CalendarDays size={20} className="text-cyan-400" />

        <span className="text-white">{new Date().toLocaleDateString()}</span>
      </div>
    </div>
  );
}

export default DashboardHeader;
