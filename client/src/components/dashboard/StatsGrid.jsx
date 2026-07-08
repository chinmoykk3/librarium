function StatsGrid({ dashboard }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <div className="bg-[#111827] rounded-xl p-6">
        <h3 className="text-gray-400">Books</h3>
        <h1 className="text-4xl text-white font-bold">
          {dashboard.totalBooks}
        </h1>
      </div>

      <div className="bg-[#111827] rounded-xl p-6">
        <h3 className="text-gray-400">Members</h3>
        <h1 className="text-4xl text-white font-bold">
          {dashboard.totalMembers}
        </h1>
      </div>

      <div className="bg-[#111827] rounded-xl p-6">
        <h3 className="text-gray-400">Issued</h3>
        <h1 className="text-4xl text-white font-bold">
          {dashboard.issuedBooks}
        </h1>
      </div>

      <div className="bg-[#111827] rounded-xl p-6">
        <h3 className="text-gray-400">Overdue</h3>
        <h1 className="text-4xl text-white font-bold text-red-400">
          {dashboard.overdueBooks}
        </h1>
      </div>
    </div>
  );
}

export default StatsGrid;
