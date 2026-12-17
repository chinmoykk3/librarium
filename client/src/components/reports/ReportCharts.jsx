import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TbChartBar, TbChartDonut } from "react-icons/tb";
import { CHART_PALETTE } from "../../utils/chartPalette";
import { useTheme } from "../../context/ThemeContext";

function ReportCharts({ reports = {} }) {
  const isLight = useTheme()?.theme === "light";

  const gridColor = isLight ? "#E2E8F0" : "#232D3B";
  const axisColor = isLight ? "#CBD5E1" : "#334155";
  const tickColor = isLight ? "#475569" : "#94A3B8";
  const surfaceColor = isLight ? "#FFFFFF" : "#11161D";
  const tooltipBg = isLight ? "#FFFFFF" : "#171E27";
  const tooltipBorder = isLight ? "#CBD5E1" : "#334155";
  const tooltipText = isLight ? "#0F172A" : "#F1F5F9";
  const cursorFill = isLight
    ? "rgba(241, 245, 249, 0.75)"
    : "rgba(29, 38, 50, 0.55)";

  const monthlyData = reports.monthlyBorrowings || [];
  const categoryData = reports.categoryData || [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-6">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 h-[390px] flex flex-col print:bg-white print:border-[#0F172A] print:rounded-none print:break-inside-avoid">
        <div className="pb-4 mb-4 border-b border-[var(--border-hairline)] print:border-[#CBD5E1]">
          <div className="flex items-center gap-2">
            <TbChartBar
              size={18}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)] shrink-0"
            />
            <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] print:text-[#0F172A]">
              Monthly Borrowings
            </h2>
          </div>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5 print:text-[#475569]">
            Circulation volume by calendar month
          </p>
        </div>

        {monthlyData.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--text-secondary)]">
            No monthly circulation data available.
          </div>
        ) : (
          <div className="flex-1 min-h-0 tabular-nums">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  stroke={gridColor}
                  strokeDasharray="2 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  stroke={axisColor}
                  tick={{ fill: tickColor, fontSize: 12 }}
                  tickLine={false}
                />
                <YAxis
                  stroke={axisColor}
                  tick={{
                    fill: tickColor,
                    fontSize: 12,
                    fontFamily: "var(--font-mono)",
                  }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: cursorFill }}
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: "4px",
                    color: tooltipText,
                    fontSize: "12px",
                    fontFamily: "var(--font-mono)",
                  }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: "12px",
                    color: tickColor,
                    paddingTop: "8px",
                  }}
                />
                <Bar
                  dataKey="total"
                  name="Issued Volumes"
                  fill="#2563EB"
                  radius={[2, 2, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 h-[390px] flex flex-col print:bg-white print:border-[#0F172A] print:rounded-none print:break-inside-avoid">
        <div className="pb-4 mb-4 border-b border-[var(--border-hairline)] print:border-[#CBD5E1]">
          <div className="flex items-center gap-2">
            <TbChartDonut
              size={18}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)] shrink-0"
            />
            <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] print:text-[#0F172A]">
              Books by Category
            </h2>
          </div>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5 print:text-[#475569]">
            Holdings distribution across subject categories
          </p>
        </div>

        {categoryData.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--text-secondary)]">
            No category distribution data available.
          </div>
        ) : (
          <div className="flex-1 min-h-0 tabular-nums">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="category"
                  cx="50%"
                  cy="48%"
                  outerRadius={98}
                  innerRadius={54}
                  paddingAngle={2}
                  stroke={surfaceColor}
                  strokeWidth={1}
                >
                  {categoryData.map((entry, index) => (
                    <Cell
                      key={entry.category || index}
                      fill={CHART_PALETTE[index % CHART_PALETTE.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: "4px",
                    color: tooltipText,
                    fontSize: "12px",
                    fontFamily: "var(--font-mono)",
                  }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: "12px",
                    color: tickColor,
                    paddingTop: "8px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

export default ReportCharts;
