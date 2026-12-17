import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TbChartBar } from "react-icons/tb";
import { useTheme } from "../../context/ThemeContext";

function BorrowChart({ data = [] }) {
  const isLight = useTheme()?.theme === "light";

  const gridColor = isLight ? "#E2E8F0" : "#232D3B";
  const axisColor = isLight ? "#CBD5E1" : "#334155";
  const tickColor = isLight ? "#475569" : "#94A3B8";
  const tooltipBg = isLight ? "#FFFFFF" : "#171E27";
  const tooltipBorder = isLight ? "#CBD5E1" : "#334155";
  const tooltipText = isLight ? "#0F172A" : "#F1F5F9";
  const cursorFill = isLight
    ? "rgba(241, 245, 249, 0.75)"
    : "rgba(29, 38, 50, 0.55)";

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 h-[400px] flex flex-col">
      <div className="flex items-start justify-between gap-3 pb-4 mb-4 border-b border-[var(--border-hairline)]">
        <div>
          <div className="flex items-center gap-2">
            <TbChartBar
              size={18}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)] shrink-0"
            />
            <h3 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Monthly Borrowings
            </h3>
          </div>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5">
            Volumes issued per calendar month
          </p>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-secondary)] text-[13px] gap-2">
          <TbChartBar
            size={24}
            strokeWidth={1.6}
            className="text-[var(--text-muted)]"
          />
          <span>No borrowing circulation data available.</span>
        </div>
      ) : (
        <div className="flex-1 min-h-0 tabular-nums">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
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
  );
}

export default BorrowChart;
