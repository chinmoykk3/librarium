import { Bell, Search } from "lucide-react";

function Navbar() {
  return (
    <header className="bg-[#111827] border-b border-gray-800 h-20 flex items-center justify-between px-8">
      {/* Search */}
      <div className="relative w-96">
        <Search className="absolute left-4 top-3.5 text-gray-400" size={18} />

        <input
          type="text"
          placeholder="Search..."
          className="w-full bg-[#1F2937] rounded-xl py-3 pl-11 pr-4 text-white outline-none"
        />
      </div>

      {/* Right Side */}
      <div className="flex items-center gap-6">
        <Bell className="text-gray-400 cursor-pointer" />

        <img
          src="https://ui-avatars.com/api/?name=Admin"
          alt="Admin"
          className="w-11 h-11 rounded-full"
        />
      </div>
    </header>
  );
}

export default Navbar;
