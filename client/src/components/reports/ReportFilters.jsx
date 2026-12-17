import { useState } from "react";
import { TbFilter, TbRefresh } from "react-icons/tb";

const DEFAULT_FILTERS = {
  fromDate: "",
  toDate: "",
  scope: "all",
};

function ReportFilters({ filters = DEFAULT_FILTERS, onApply, onReset }) {
  const [draft, setDraft] = useState(filters);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onApply) {
      onApply(draft);
    }
  };

  const handleReset = () => {
    setDraft(DEFAULT_FILTERS);
    if (onReset) {
      onReset();
    }
  };

  const inputClass =
    "h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none transition-colors";

  return (
    <form
      onSubmit={handleSubmit}
      className="print:hidden bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4"
    >
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <label
            htmlFor="report-from-date"
            className="block text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-1.5"
          >
            From Date
          </label>
          <input
            id="report-from-date"
            type="date"
            value={draft.fromDate}
            onChange={(e) => setDraft({ ...draft, fromDate: e.target.value })}
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>

        <div>
          <label
            htmlFor="report-to-date"
            className="block text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-1.5"
          >
            To Date
          </label>
          <input
            id="report-to-date"
            type="date"
            value={draft.toDate}
            onChange={(e) => setDraft({ ...draft, toDate: e.target.value })}
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>

        <div>
          <label
            htmlFor="report-scope"
            className="block text-[11px] leading-[16px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-1.5"
          >
            Report Scope
          </label>
          <select
            id="report-scope"
            value={draft.scope}
            onChange={(e) => setDraft({ ...draft, scope: e.target.value })}
            className={inputClass}
          >
            <option value="all">All Reports</option>
            <option value="books">Books &amp; Catalog</option>
            <option value="members">Members Registry</option>
            <option value="borrowings">Borrowings &amp; Circulation</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="submit"
            className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer flex-1 md:flex-initial"
          >
            <TbFilter size={16} strokeWidth={1.6} />
            <span>Apply Filter</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="h-9 px-3 rounded-[4px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-strong)] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <TbRefresh
              size={15}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)]"
            />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </form>
  );
}

export default ReportFilters;
