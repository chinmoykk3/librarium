import { useState } from "react";
import {
  TbFileSpreadsheet,
  TbFileTypePdf,
  TbPrinter,
} from "react-icons/tb";
import { toast } from "react-toastify";

import { extractErrorMessage } from "../../api/axios";
import {
  exportServerExcel,
  exportServerPdf,
} from "../../services/reportService";

const EXPORT_TYPES = [
  { value: "borrowings", label: "Circulation Ledger" },
  { value: "books", label: "Catalog Books" },
  { value: "members", label: "Member Registry" },
  { value: "fines", label: "Fine Ledger" },
];

function ExportButtons() {
  const [exportType, setExportType] = useState("borrowings");
  const [downloading, setDownloading] = useState("");

  const btnClass =
    "h-9 px-3.5 rounded-[4px] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer";

  const handleServerExcel = async () => {
    try {
      setDownloading("excel");
      await exportServerExcel(exportType);
    } catch (err) {
      toast.error(
        extractErrorMessage(err, "Unable to generate server Excel export")
      );
    } finally {
      setDownloading("");
    }
  };

  const handleServerPdf = async () => {
    try {
      setDownloading("pdf");
      await exportServerPdf(exportType);
    } catch (err) {
      toast.error(
        extractErrorMessage(err, "Unable to generate server PDF export")
      );
    } finally {
      setDownloading("");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5 print:hidden">
      <select
        value={exportType}
        onChange={(e) => setExportType(e.target.value)}
        aria-label="Select report dataset"
        className="h-9 px-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
      >
        {EXPORT_TYPES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={handleServerExcel}
        disabled={downloading === "excel"}
        className={btnClass}
      >
        <TbFileSpreadsheet
          size={16}
          strokeWidth={1.6}
          className="text-[#15803D] dark:text-[#34D399]"
        />
        <span>{downloading === "excel" ? "Exporting..." : "Server Excel"}</span>
      </button>

      <button
        type="button"
        onClick={handleServerPdf}
        disabled={downloading === "pdf"}
        className={btnClass}
      >
        <TbFileTypePdf
          size={16}
          strokeWidth={1.6}
          className="text-[#B91C1C] dark:text-[#F87171]"
        />
        <span>{downloading === "pdf" ? "Exporting..." : "Server PDF"}</span>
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
