const SEGMENT_PALETTE = [
  { fill: "#168344", label: "Green" },
  { fill: "#347FC1", label: "Blue" },
  { fill: "#F1DE56", label: "Yellow" },
  { fill: "#34789D", label: "Deep Blue" },
  { fill: "#B87919", label: "Amber" },
];

function SegmentBar({ data = [] }) {
  const normalized = (Array.isArray(data) ? data : [])
    .filter((item) => Number(item?.total || item?.count || 0) > 0)
    .slice(0, 5)
    .map((item, index) => ({
      name: item.category || "Uncategorized",
      value: Number(item.total || item.count || 0),
      color: SEGMENT_PALETTE[index % SEGMENT_PALETTE.length].fill,
    }));

  const totalCount = normalized.reduce((acc, item) => acc + item.value, 0);

  return (
    <section
      aria-label="Holdings breakdown by category"
      className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] p-6 sm:p-7 shadow-[var(--shadow-editorial)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div>
          <span className="block font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            COLLECTION SHARE — TOP CATEGORIES
          </span>
          <h2 className="font-head text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] mt-1">
            Catalog Distribution
          </h2>
        </div>

        <span className="font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
          {totalCount.toLocaleString("en-IN")} titles across {normalized.length} segments
        </span>
      </div>

      {normalized.length === 0 ? (
        <p className="text-[13px] text-[var(--text-muted)] py-3">
          Add catalog holdings with categories to display segment proportions.
        </p>
      ) : (
        <>
          <div
            className="h-[12px] w-full rounded-[6px] bg-[var(--bg-subtle)] overflow-hidden flex gap-[2px]"
            role="img"
            aria-label="Segmented bar chart of top catalog categories"
          >
            {normalized.map((seg) => {
              const pct = totalCount > 0 ? (seg.value / totalCount) * 100 : 0;
              return (
                <div
                  key={seg.name}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: seg.color,
                  }}
                  title={`${seg.name}: ${seg.value} (${pct.toFixed(1)}%)`}
                  className="h-full first:rounded-l-[6px] last:rounded-r-[6px]"
                />
              );
            })}
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {normalized.map((seg) => {
              const pct = totalCount > 0 ? (seg.value / totalCount) * 100 : 0;
              return (
                <div
                  key={seg.name}
                  className="flex items-start justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                      {seg.name}
                    </span>
                  </div>
                  <div className="text-right font-mono text-[12px] tabular-nums shrink-0">
                    <span className="block font-semibold text-[var(--text-primary)]">
                      {seg.value.toLocaleString("en-IN")}
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

export default SegmentBar;
