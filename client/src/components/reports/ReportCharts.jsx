import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";

const COLORS = [
  "#06b6d4",
  "#3b82f6",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
];

function ReportCharts({ reports }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-8">
      {/* Monthly Borrowings */}

      <div className="bg-[#111827] rounded-2xl p-6">
        <h2 className="text-white text-2xl font-bold mb-6">
          Monthly Borrowings
        </h2>

        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={reports.monthlyBorrowings}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="month" stroke="#fff" />
            <YAxis stroke="#fff" />
            <Tooltip />
            <Legend />

            <Bar dataKey="total" fill="#06b6d4" radius={[10, 10, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Category Pie */}

      <div className="bg-[#111827] rounded-2xl p-6">
        <h2 className="text-white text-2xl font-bold mb-6">
          Books by Category
        </h2>

        <ResponsiveContainer width="100%" height={320}>
          <PieChart>
            <Pie
              data={reports.categoryData}
              dataKey="value"
              nameKey="category"
              outerRadius={110}
              label
            >
              {reports.categoryData.map((entry, index) => (
                <Cell key={index} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>

            <Tooltip />

            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default ReportCharts;
