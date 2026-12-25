import { useMemo } from "react";

const HEATMAP_LEVELS = [
  {
    min: 0,
    max: 0,
    lightClass: "bg-[#E5E2D9] dark:bg-[#1E2631]",
    label: "No activity",
  },
  {
    min: 1,
    max: 1,
    lightClass: "bg-[#D0EBDD] dark:bg-[#163826]",
    label: "1 borrowing",
  },
  {
    min: 2,
    max: 2,
    lightClass: "bg-[#8CCBA6] dark:bg-[#1E5B3B]",
    label: "2 borrowings",
  },
  {
    min: 3,
    max: 4,
    lightClass: "bg-[#4BA774] dark:bg-[#237B4C]",
    label: "3–4 borrowings",
  },
  {
    min: 5,
    max: Infinity,
    lightClass: "bg-[#168344] dark:bg-[#28A75D]",
    label: "5+ borrowings",
  },
];

function getLevelClass(count) {
  for (const level of HEATMAP_LEVELS) {
    if (count >= level.min && count <= level.max) {
      return level.lightClass;
    }
  }
  return HEATMAP_LEVELS[0].lightClass;
}

function formatDayLabel(dateObj, count) {
  const day = dateObj.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${day}: ${count} ${count === 1 ? "borrowing" : "borrowings"}`;
}

function ActivityHeatmap({ data = [], isAdmin = true }) {
  const { weeks, totalCount, activeDays } = useMemo(() => {
    const countsByDate = new Map();
    for (const row of Array.isArray(data) ? data : []) {
      if (row?.date) {
        countsByDate.set(String(row.date).slice(0, 10), Number(row.count || 0));
      }
    }

    const totalDays = 364; // 52 weeks × 7 days
    const today = new Date();
    const endUtc = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    );

    const gridWeeks = [];
    let currentWeek = [];
    let sum = 0;
    let active = 0;

    for (let i = totalDays - 1; i >= 0; i -= 1) {
      const cellDate = new Date(endUtc.getTime() - i * 86400000);
      const iso = cellDate.toISOString().slice(0, 10);
      const count = countsByDate.get(iso) || 0;
      sum += count;
      if (count > 0) active += 1;

      currentWeek.push({
        iso,
        count,
        label: formatDayLabel(cellDate, count),
      });

      if (currentWeek.length === 7) {
        gridWeeks.push(currentWeek);
        currentWeek = [];
      }
    }

    if (currentWeek.length > 0) {
      gridWeeks.push(currentWeek);
    }

    return { weeks: gridWeeks, totalCount: sum, activeDays: active };
  }, [data]);

  return (
    <section
      aria-label="Daily circulation activity heatmap"
      className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] p-6 sm:p-7 shadow-[var(--shadow-editorial)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <span className="block font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            {isAdmin ? "DAILY CIRCULATION — 52 WEEK HEATMAP" : "MY READING ACTIVITY — 52 WEEKS"}
          </span>
          <h2 className="font-head text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] mt-1">
            {totalCount.toLocaleString("en-IN")} borrowings across{" "}
            <span className="text-[#168344] dark:text-[#4BA774] tabular-nums">
              {activeDays}
            </span>{" "}
            active {activeDays === 1 ? "day" : "days"}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
          <span>Less</span>
          {HEATMAP_LEVELS.map((lvl) => (
            <span
              key={lvl.label}
              title={lvl.label}
              className={`inline-block w-[12px] h-[12px] rounded-[2px] ${lvl.lightClass}`}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px] min-w-max">
          {weeks.map((week, wIdx) => (
            <div key={week[0]?.iso || wIdx} className="flex flex-col gap-[3px]">
              {week.map((cell) => (
                <div
                  key={cell.iso}
                  title={cell.label}
                  aria-label={cell.label}
                  className={`w-[12px] h-[12px] rounded-[2px] ${getLevelClass(cell.count)} transition-colors`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default ActivityHeatmap;
