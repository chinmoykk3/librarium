function ReportFilters() {
  return (
    <div className="bg-[#111827] rounded-2xl p-6 flex gap-4">
      <input
        type="date"
        className="bg-[#1F2937] px-4 py-3 rounded-xl text-white"
      />

      <input
        type="date"
        className="bg-[#1F2937] px-4 py-3 rounded-xl text-white"
      />

      <select className="bg-[#1F2937] px-4 py-3 rounded-xl text-white">
        <option>All Reports</option>

        <option>Books</option>

        <option>Members</option>

        <option>Borrowings</option>
      </select>

      <button className="bg-cyan-600 hover:bg-cyan-700 px-6 rounded-xl text-white">
        Filter
      </button>
    </div>
  );
}

export default ReportFilters;
