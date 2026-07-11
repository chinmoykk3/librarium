import { CalendarDays, Bell, UserCircle, Sparkles } from "lucide-react";
import NotificationBell from "../notifications/NotificationBell";

function DashboardHeader() {
  const hour = new Date().getHours();

  let greeting = "Good Evening";

  if (hour < 12) greeting = "Good Morning";
  else if (hour < 17) greeting = "Good Afternoon";

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-6 mb-8">
      {/* Left */}
      <div>
        <div className="flex items-center gap-3">
          <Sparkles className="text-cyan-400" size={28} />

          <h1 className="text-4xl font-bold text-white">
            {greeting}, Admin 👋
          </h1>
        </div>

        <p className="text-gray-400 mt-3 text-lg">
          Welcome back to <span className="text-cyan-400">Librarium</span>.
          Here's what's happening today.
        </p>
      </div>

      {/* Right */}
      <div className="flex items-center gap-4">
        {/* Date */}
        <div className="bg-[#111827] border border-gray-800 px-5 py-3 rounded-2xl flex items-center gap-3 shadow-lg">
          <CalendarDays className="text-cyan-400" size={22} />

          <div>
            <p className="text-xs text-gray-400">Today</p>
            <p className="text-white text-sm font-semibold">{today}</p>
          </div>
        </div>

        {/* Notification */}
        <NotificationBell />

        {/* Profile */}
        <button className="flex items-center gap-3 bg-[#111827] border border-gray-800 px-4 py-3 rounded-2xl hover:bg-[#1F2937] transition">
          <UserCircle className="text-cyan-400" size={28} />

          <div className="hidden md:block text-left">
            <p className="text-white font-semibold">Administrator</p>

            <p className="text-xs text-gray-400">Library Admin</p>
          </div>
        </button>
      </div>
    </div>
  );
}

export default DashboardHeader;
