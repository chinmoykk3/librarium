import { useEffect, useState } from "react";

import MainLayout from "../layouts/MainLayout";

import ReportHeader from "../components/reports/ReportHeader";
import ReportStats from "../components/reports/ReportStats";
import ReportFilters from "../components/reports/ReportFilters";
import ReportTable from "../components/reports/ReportTable";
import ReportCharts from "../components/reports/ReportCharts";
import Loader from "../components/common/Loader";

import { getReports } from "../services/reportService";

const INITIAL_FILTERS = {
  fromDate: "",
  toDate: "",
  scope: "all",
};

function Reports() {
  const [reports, setReports] = useState(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);

  useEffect(() => {
    let cancelled = false;

    const loadReports = async () => {
      try {
        const res = await getReports();
        if (!cancelled) {
          setReports(res.data);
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

  return (
    <MainLayout>
      <ReportHeader reports={reports} filters={filters} />

      <ReportStats reports={reports} />

      <ReportCharts reports={reports} />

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
