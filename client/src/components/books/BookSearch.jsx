import { TbSearch } from "react-icons/tb";

function BookSearch({ search, setSearch }) {
  return (
    <div className="relative w-full sm:w-72">
      <TbSearch
        size={16}
        strokeWidth={1.6}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
      />
      <input
        type="text"
        placeholder="Title, Author, ISBN, Category..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
      />
    </div>
  );
}

export default BookSearch;
