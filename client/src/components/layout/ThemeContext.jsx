import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      className="bg-[#1F2937] hover:bg-[#374151] p-3 rounded-xl transition"
    >
      {theme === "dark" ? (
        <Sun className="text-yellow-400" size={20} />
      ) : (
        <Moon className="text-cyan-400" size={20} />
      )}
    </button>
  );
}

export default ThemeToggle;
