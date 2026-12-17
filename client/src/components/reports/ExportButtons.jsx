import {
  TbFileSpreadsheet,
  TbFileTypePdf,
  TbPrinter,
} from "react-icons/tb";
import { exportExcel } from "../../utils/exportExcel";
import { exportPDF } from "../../utils/exportPDF";

function ExportButtons({ reports }) {
  const btnClass =
    "h-9 px-3.5 rounded-[4px] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer";

  return (
    <div className="flex flex-wrap items-center gap-2.5 print:hidden">
      <button
        type="button"
        onClick={() => exportExcel(reports)}
        className={btnClass}
      >
        <TbFileSpreadsheet
          size={16}
          strokeWidth={1.6}
          className="text-[#15803D] dark:text-[#34D399]"
        />
        <span>Export Excel</span>
      </button>

      <button
        type="button"
        onClick={() => exportPDF(reports)}
        className={btnClass}
      >
        <TbFileTypePdf
          size={16}
          strokeWidth={1.6}
          className="text-[#B91C1C] dark:text-[#F87171]"
        />
        <span>Export PDF</span>
      </button>

      <button
        type="button"
        onClick={() => window.print()}
        className={btnClass}
      >
        <TbPrinter
          size={16}
          strokeWidth={1.6}
          className="text-[var(--text-secondary)]"
        />
        <span>Print Report</span>
      </button>
    </div>
  );
}

export default ExportButtons;
