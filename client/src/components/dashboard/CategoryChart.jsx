import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

import { PieChart as PieChartIcon } from "lucide-react";

const COLORS = [
  "#06B6D4",
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
];

function CategoryChart({ data = [] }) {
  return (
    <div className="bg-[#111827] rounded-2xl p-6 h-[430px] border border-gray-800 shadow-lg hover:border-cyan-500 transition duration-300">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="bg-purple-500/20 p-3 rounded-xl">
          <PieChartIcon className="text-purple-400" size={24} />
        </div>

        <div>
          <h2 className="text-2xl font-bold text-white">Books by Category</h2>

          <p className="text-gray-400 text-sm">
            Distribution of books across categories
          </p>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-[300px] flex items-center justify-center text-gray-500">
          No category data available.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="80%">
          <PieChart>
            <Pie
              data={data}
              dataKey="total"
              nameKey="category"
              outerRadius={110}
              innerRadius={55}
              paddingAngle={3}
              label
              animationDuration={1000}
            >
              {data.map((entry, index) => (
                <Cell key={index} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>

            <Tooltip
              contentStyle={{
                backgroundColor: "#1F2937",
                border: "1px solid #374151",
                borderRadius: "12px",
                color: "#fff",
              }}
            />

            <Legend />
          </PieChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default CategoryChart;
