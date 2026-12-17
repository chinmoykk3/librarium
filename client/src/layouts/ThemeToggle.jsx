import { TbMoon, TbSun } from "react-icons/tb";
import { useTheme } from "../context/ThemeContext";

function ThemeToggle({ className = "" }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#2563EB] cursor-pointer ${className}`}
    >
      {isDark ? (
        <TbSun size={16} strokeWidth={1.6} aria-hidden="true" />
      ) : (
        <TbMoon size={16} strokeWidth={1.6} aria-hidden="true" />
      )}
    </button>
  );
}

export default ThemeToggle;
