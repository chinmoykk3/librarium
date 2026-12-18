import { useEffect, useState } from "react";
import { TbCash, TbClockExclamation } from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";

import ReportHeader from "../components/reports/ReportHeader";
import ReportStats from "../components/reports/ReportStats";
import ReportFilters from "../components/reports/ReportFilters";
import ReportTable from "../components/reports/ReportTable";
import ReportCharts from "../components/reports/ReportCharts";
import Loader from "../components/common/Loader";

import {
  getReports,
  getAnalyticsReconciliation,
  getAnalyticsAging,
} from "../services/reportService";

const INITIAL_FILTERS = {
  fromDate: "",
  toDate: "",
  scope: "all",
};

const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

function Reports() {
  const [reports, setReports] = useState(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [reconciliation, setReconciliation] = useState(null);
  const [aging, setAging] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const loadReports = async () => {
      try {
        const [res, recData, agingData] = await Promise.all([
          getReports(),
          getAnalyticsReconciliation().catch(() => null),
          getAnalyticsAging().catch(() => null),
        ]);
        if (!cancelled) {
          setReports(res.data);
          setReconciliation(recData);
          setAging(agingData);
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadReports();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!reports) {
    return (
      <MainLayout>
        <Loader />
      </MainLayout>
    );
  }

  const reconciliationRows = Array.isArray(reconciliation)
    ? reconciliation
    : Array.isArray(reconciliation?.by_method)
    ? reconciliation.by_method
    : Array.isArray(reconciliation?.methods)
    ? reconciliation.methods
    : [];

  const agingBuckets = Array.isArray(aging)
    ? aging
    : Array.isArray(aging?.buckets)
    ? aging.buckets
    : aging && typeof aging === "object"
    ? Object.entries(aging)
        .filter(([k]) => /^\d/.test(k))
        .map(([bucket, value]) => ({
          bucket,
          count: typeof value === "object" ? value?.count ?? 0 : 0,
          total_paise:
            typeof value === "object"
              ? value?.total_paise ?? value?.amount_paise
              : undefined,
          total: typeof value === "object" ? value?.total ?? value?.amount : value,
        }))
    : [];

  return (
    <MainLayout>
      <ReportHeader reports={reports} filters={filters} />

      <ReportStats reports={reports} />

      <ReportCharts reports={reports} />

      {/* Cash Register Reconciliation & Receivables Aging */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="px-5 py-3.5 bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] flex items-center gap-2">
            <TbCash
              size={16}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)]"
            />
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Cash-Register Reconciliation
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Method</th>
                  <th className="px-4 py-2 text-center">Transactions</th>
                  <th className="px-4 py-2 text-right">Collected</th>
                </tr>
              </thead>
              <tbody>
                {reconciliationRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan="3"
                      className="px-4 py-6 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No settled payment records for reconciliation.
                    </td>
                  </tr>
                ) : (
                  reconciliationRows.map((row) => {
                    const amount =
                      row.total_paise !== undefined
                        ? Number(row.total_paise) / 100
                        : Number(row.total ?? row.amount ?? 0);
                    return (
                      <tr
                        key={row.method}
                        className="border-b border-[var(--border-hairline)] last:border-b-0"
                      >
                        <td className="px-4 py-2.5 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                          {row.method}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                          {row.count ?? row.tx_count ?? 0}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatINR(amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="px-5 py-3.5 bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] flex items-center gap-2">
            <TbClockExclamation
              size={16}
              strokeWidth={1.6}
              className="text-[var(--text-secondary)]"
            />
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Unpaid Receivables Aging
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Aging Bucket</th>
                  <th className="px-4 py-2 text-center">Items</th>
                  <th className="px-4 py-2 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {agingBuckets.length === 0 ? (
                  <tr>
                    <td
                      colSpan="3"
                      className="px-4 py-6 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No unpaid fine receivables pending.
                    </td>
                  </tr>
                ) : (
                  agingBuckets.map((row) => {
                    const amount =
                      row.total_paise !== undefined
                        ? Number(row.total_paise) / 100
                        : Number(row.total ?? row.amount ?? 0);
                    return (
                      <tr
                        key={row.bucket || row.label}
                        className="border-b border-[var(--border-hairline)] last:border-b-0"
                      >
                        <td className="px-4 py-2.5 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                          {row.bucket || row.label} days
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                          {row.count ?? 0}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatINR(amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="mt-6">
        <ReportFilters
          filters={filters}
          onApply={(next) => setFilters(next)}
          onReset={() => setFilters(INITIAL_FILTERS)}
        />
      </div>

      <div className="mt-6">
        <ReportTable reports={reports} filters={filters} />
      </div>
    </MainLayout>
  );
}

export default Reports;
