import { NavLink } from "react-router-dom";
import { FaMoneyBillWave } from "react-icons/fa";

import {
  LayoutDashboard,
  BookOpen,
  Users,
  Repeat,
  FileBarChart,
  Settings,
  UserCircle,
  LogOut,
  Library,
} from "lucide-react";

const menu = [
  {
    name: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Books",
    path: "/books",
    icon: BookOpen,
  },
  {
    name: "Members",
    path: "/members",
    icon: Users,
  },
  {
    name: "Borrowings",
    path: "/borrowings",
    icon: Repeat,
  },
  {
    name: "Fines",
    path: "/fines",
    icon: FaMoneyBillWave,
  },
  {
    name: "Reports",
    path: "/reports",
    icon: FileBarChart,
  },
  {
    name: "Settings",
    path: "/settings",
    icon: Settings,
  },
  {
    name: "Profile",
    path: "/profile",
    icon: UserCircle,
  },
];

function Sidebar() {
  return (
    <aside className="w-72 bg-[#0F172A] text-white min-h-screen flex flex-col border-r border-gray-800">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-8 border-b border-gray-800">
        <Library className="text-cyan-400" size={34} />

        <div>
          <h1 className="text-2xl font-bold">Librarium</h1>

          <p className="text-sm text-gray-400">Library Management</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-6 space-y-2">
        {menu.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-4 px-5 py-3 rounded-xl transition-all ${
                  isActive
                    ? "bg-cyan-600 text-white"
                    : "hover:bg-[#1E293B] text-gray-300"
                }`
              }
            >
              <Icon size={22} />

              <span className="font-medium">{item.name}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Logout */}
      <div className="p-4 border-t border-gray-800">
        <button className="w-full flex items-center gap-3 px-5 py-3 rounded-xl hover:bg-red-600 transition">
          <LogOut size={20} />
          Logout
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
