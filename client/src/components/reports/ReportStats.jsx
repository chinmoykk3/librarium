function Card({ title, value, color }) {
  return (
    <div className="bg-[#111827] rounded-2xl p-6 shadow-lg">
      <p className="text-gray-400">{title}</p>

      <h2 className="text-4xl font-bold mt-2" style={{ color }}>
        {value}
      </h2>
    </div>
  );
}

function ReportStats({ reports }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6">
      <Card title="Books" value={reports.totalBooks} color="#06b6d4" />

      <Card title="Members" value={reports.totalMembers} color="#22c55e" />

      <Card title="Issued" value={reports.issuedBooks} color="#f59e0b" />

      <Card title="Returned" value={reports.returnedBooks} color="#10b981" />

      <Card title="Overdue" value={reports.overdueBooks} color="#ef4444" />

      <Card
        title="Categories"
        value={reports.totalCategories}
        color="#a855f7"
      />
    </div>
  );
}

export default ReportStats;
