import { NavLink } from "react-router-dom";
import {
  FaBook,
  FaUsers,
  FaExchangeAlt,
  FaChartBar,
  FaCog,
  FaSignOutAlt,
  FaHome,
} from "react-icons/fa";

function Sidebar() {
  const menus = [
    {
      name: "Dashboard",
      icon: <FaHome />,
      path: "/dashboard",
    },
    {
      name: "Books",
      icon: <FaBook />,
      path: "/books",
    },
    {
      name: "Members",
      icon: <FaUsers />,
      path: "/members",
    },
    {
      name: "Borrowings",
      icon: <FaExchangeAlt />,
      path: "/borrowings",
    },
    {
      name: "Reports",
      icon: <FaChartBar />,
      path: "/reports",
    },
    {
      name: "Settings",
      icon: <FaCog />,
      path: "/settings",
    },
  ];

  return (
    <aside className="fixed left-0 top-0 w-72 h-screen bg-[#111827] border-r border-cyan-500/20">
      <div className="h-24 flex items-center justify-center border-b border-cyan-500/20">
        <h1 className="text-3xl font-black text-cyan-400">📚 Librarium</h1>
      </div>

      <div className="mt-8 px-4">
        {menus.map((menu) => (
          <NavLink
            key={menu.name}
            to={menu.path}
            className={({ isActive }) =>
              `flex items-center gap-4 px-5 py-4 rounded-xl mb-3 transition-all ${
                isActive
                  ? "bg-cyan-600 text-white"
                  : "text-gray-300 hover:bg-cyan-600/20 hover:text-white"
              }`
            }
          >
            <span className="text-xl">{menu.icon}</span>
            <span>{menu.name}</span>
          </NavLink>
        ))}
      </div>

      <div className="absolute bottom-8 left-0 w-full px-4">
        <button
          className="
          w-full
          flex
          items-center
          justify-center
          gap-3
          py-4
          rounded-xl
          bg-red-500
          hover:bg-red-600
          transition
          "
        >
          <FaSignOutAlt />
          Logout
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
