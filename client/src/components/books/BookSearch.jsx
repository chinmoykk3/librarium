function BookSearch({ search, setSearch }) {
  return (
    <input
      type="text"
      placeholder="Search books..."
      value={search}
      onChange={(e) => setSearch(e.target.value)}
      className="
      w-80
      px-4
      py-3
      rounded-xl
      bg-[#111827]
      border
      border-cyan-500/20
      text-white
      outline-none
      focus:border-cyan-500
      "
    />
  );
}

export default BookSearch;
