function ReportTable({ reports = {}, filters = {} }) {
  const scope = filters?.scope || "all";

  const now = new Date();
  const reportDate =
    filters?.toDate ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;

  const overdueCount = Number(reports.overdueBooks || 0);
  const issuedCount = Number(reports.issuedBooks || 0);

  const allRows = [
    {
      group: "books",
      domain: "Catalog",
      metric: "Total Cataloged Books",
      value: Number(reports.totalBooks || 0),
      status: "Active",
      tone: "neutral",
    },
    {
      group: "books",
      domain: "Catalog",
      metric: "Subject Categories",
      value: Number(reports.totalCategories || 0),
      status: "Indexed",
      tone: "neutral",
    },
    {
      group: "members",
      domain: "Patron Registry",
      metric: "Registered Members",
      value: Number(reports.totalMembers || 0),
      status: "Active",
      tone: "green",
    },
    {
      group: "borrowings",
      domain: "Circulation",
      metric: "Active Issued Loans",
      value: issuedCount,
      status: issuedCount > 0 ? "In Circulation" : "Clear",
      tone: issuedCount > 0 ? "amber" : "green",
    },
    {
      group: "borrowings",
      domain: "Circulation",
      metric: "Returned Volumes",
      value: Number(reports.returnedBooks || 0),
      status: "Completed",
      tone: "green",
    },
    {
      group: "borrowings",
      domain: "Circulation",
      metric: "Overdue Returns",
      value: overdueCount,
      status: overdueCount > 0 ? "Action Required" : "On Schedule",
      tone: overdueCount > 0 ? "red" : "green",
    },
  ];

  const visibleRows =
    scope === "all" ? allRows : allRows.filter((row) => row.group === scope);

  const toneClasses = {
    green:
      "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399]",
    amber:
      "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] dark:border-[#78350F] dark:bg-[#451A03]/40 dark:text-[#FBBF24]",
    red: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171]",
    neutral:
      "border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]",
  };

  const dotClasses = {
    green: "bg-[#15803D] dark:bg-[#34D399]",
    amber: "bg-[#B45309] dark:bg-[#FBBF24]",
    red: "bg-[#B91C1C] dark:bg-[#F87171]",
    neutral: "bg-[#475569] dark:bg-[#94A3B8]",
  };

  const categoryRows = reports.categoryData || [];
  const totalCategoryVolumes = categoryRows.reduce(
    (sum, item) => sum + (Number(item.value) || 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto print:bg-white print:border-[#0F172A] print:rounded-none">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between print:border-[#0F172A]">
          <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] print:text-[#0F172A]">
            Operational Summary Ledger
          </h2>
          <span className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)] print:text-[#475569]">
            {visibleRows.length} Metrics
          </span>
        </div>

        <table className="w-full text-left border-collapse">
          <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] h-10 print:bg-[#F1F5F9] print:border-[#0F172A]">
            <tr>
              <th className="px-4 py-2.5 text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                Domain
              </th>
              <th className="px-4 py-2.5 text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                Metric
              </th>
              <th className="px-4 py-2.5 text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                As Of Date
              </th>
              <th className="px-4 py-2.5 text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                Status
              </th>
              <th className="px-4 py-2.5 text-right text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                Count
              </th>
            </tr>
          </thead>

          <tbody>
            {visibleRows.map((row) => (
              <tr
                key={row.metric}
                className="border-b border-[var(--border-hairline)]/70 last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors print:border-[#CBD5E1]"
              >
                <td className="px-4 py-3 text-[13px] font-medium text-[var(--text-secondary)] print:text-[#475569]">
                  {row.domain}
                </td>
                <td className="px-4 py-3 text-[14px] font-medium text-[var(--text-primary)] print:text-[#0F172A]">
                  {row.metric}
                </td>
                <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-[var(--text-secondary)] print:text-[#475569]">
                  {reportDate}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border text-[11px] font-medium tracking-[0.03em] print:border-[#0F172A] print:bg-white print:text-[#0F172A] ${
                      toneClasses[row.tone]
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-[1px] ${
                        dotClasses[row.tone]
                      }`}
                    />
                    {row.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)] print:text-[#0F172A]">
                  {row.value.toLocaleString("en-IN")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {categoryRows.length > 0 && (scope === "all" || scope === "books") && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto print:bg-white print:border-[#0F172A] print:rounded-none print:break-inside-avoid">
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between print:border-[#0F172A]">
            <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] print:text-[#0F172A]">
              Category Holdings Breakdown
            </h2>
            <span className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)] print:text-[#475569]">
              {categoryRows.length} Categories
            </span>
          </div>

          <table className="w-full text-left border-collapse">
            <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] h-10 print:bg-[#F1F5F9] print:border-[#0F172A]">
              <tr>
                <th className="px-4 py-2.5 text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                  Classification
                </th>
                <th className="px-4 py-2.5 text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                  Status
                </th>
                <th className="px-4 py-2.5 text-right text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                  Share
                </th>
                <th className="px-4 py-2.5 text-right text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] print:text-[#0F172A]">
                  Volumes
                </th>
              </tr>
            </thead>

            <tbody>
              {categoryRows.map((cat) => {
                const count = Number(cat.value || 0);
                const share =
                  totalCategoryVolumes > 0
                    ? ((count / totalCategoryVolumes) * 100).toFixed(1)
                    : "0.0";

                return (
                  <tr
                    key={cat.category}
                    className="border-b border-[var(--border-hairline)]/70 last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors print:border-[#CBD5E1]"
                  >
                    <td className="px-4 py-3 text-[14px] font-medium text-[var(--text-primary)] print:text-[#0F172A]">
                      {cat.category}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] text-[11px] font-medium tracking-[0.03em] print:border-[#0F172A] print:bg-white print:text-[#0F172A]">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#2563EB]" />
                        Cataloged
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-[var(--text-secondary)] print:text-[#475569]">
                      {share}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)] print:text-[#0F172A]">
                      {count.toLocaleString("en-IN")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default ReportTable;
