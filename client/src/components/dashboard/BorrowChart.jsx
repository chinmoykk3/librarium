import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

import { BarChart3 } from "lucide-react";

function BorrowChart({ data = [] }) {
  return (
    <div className="bg-[#111827] rounded-2xl p-6 h-[430px] border border-gray-800 shadow-lg hover:border-cyan-500 transition duration-300">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="bg-cyan-500/20 p-3 rounded-xl">
          <BarChart3 className="text-cyan-400" size={24} />
        </div>

        <div>
          <h2 className="text-2xl font-bold text-white">Monthly Borrowings</h2>

          <p className="text-gray-400 text-sm">
            Number of books issued each month
          </p>
        </div>
      </div>

      {/* Empty State */}
      {data.length === 0 ? (
        <div className="h-[300px] flex items-center justify-center text-gray-500">
          No borrowing data available.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="80%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />

            <XAxis
              dataKey="month"
              stroke="#9CA3AF"
              tick={{ fill: "#9CA3AF" }}
            />

            <YAxis stroke="#9CA3AF" tick={{ fill: "#9CA3AF" }} />

            <Tooltip
              contentStyle={{
                backgroundColor: "#1F2937",
                border: "1px solid #374151",
                borderRadius: "12px",
                color: "#fff",
              }}
            />

            <Legend />

            <Bar
              dataKey="total"
              fill="#06B6D4"
              radius={[10, 10, 0, 0]}
              animationDuration={1000}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default BorrowChart;
