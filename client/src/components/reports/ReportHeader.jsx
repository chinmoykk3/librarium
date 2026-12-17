import { TbCalendar } from "react-icons/tb";
import ExportButtons from "./ExportButtons";

function ReportHeader({ reports, filters }) {
  const now = new Date();
  const isoDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;

  const hasPeriod = filters?.fromDate || filters?.toDate;
  const periodLabel = hasPeriod
    ? `${filters.fromDate || "Start"} to ${filters.toDate || isoDate}`
    : `As of ${isoDate}`;

  return (
    <div className="pb-6 mb-6 border-b border-[var(--border-hairline)] print:border-[#0F172A]">
      <div className="hidden print:block text-[11px] font-mono uppercase tracking-[0.08em] text-[#475569] mb-1">
        Librarium · Institutional Operations &amp; Circulation Ledger
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] print:text-[#0F172A]">
            Reports &amp; Analytics
          </h1>
          <p className="text-[13px] leading-[20px] text-[var(--text-secondary)] mt-1 print:text-[#475569]">
            Consolidated catalog holdings, patron registry, and circulation audit metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="h-9 px-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center gap-2 font-mono text-[12px] tabular-nums text-[var(--text-secondary)] print:border-[#0F172A] print:text-[#0F172A]">
            <TbCalendar size={16} strokeWidth={1.6} className="shrink-0" />
            <span>{periodLabel}</span>
          </div>

          <ExportButtons reports={reports} />
        </div>
      </div>
    </div>
  );
}

export default ReportHeader;
