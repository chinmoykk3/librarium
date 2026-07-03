import { FaBell, FaSearch, FaUserCircle } from "react-icons/fa";

function Navbar() {
  return (
    <div
      className="
      h-20
      bg-[#111827]
      border-b
      border-cyan-500/20
      px-8
      flex
      items-center
      justify-between
      shadow-lg
      "
    >
      {/* Left */}
      <div>
        <h1 className="text-3xl font-bold text-white">Dashboard</h1>

        <p className="text-gray-400 text-sm">Welcome back 👋</p>
      </div>

      {/* Right */}
      <div className="flex items-center gap-6">
        {/* Search */}
        <div className="relative">
          <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />

          <input
            type="text"
            placeholder="Search..."
            className="
            w-72
            bg-[#1F2937]
            text-white
            rounded-xl
            pl-11
            pr-4
            py-3
            outline-none
            border
            border-gray-700
            focus:border-cyan-500
            transition
            "
          />
        </div>

        {/* Notification */}
        <button
          className="
          h-12
          w-12
          rounded-xl
          bg-[#1F2937]
          hover:bg-cyan-600
          transition
          flex
          items-center
          justify-center
          "
        >
          <FaBell className="text-white" />
        </button>

        {/* User */}
        <div className="flex items-center gap-3">
          <FaUserCircle className="text-5xl text-cyan-400" />

          <div>
            <h3 className="text-white font-semibold">Administrator</h3>

            <p className="text-gray-400 text-sm">admin@librarium.com</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Navbar;
