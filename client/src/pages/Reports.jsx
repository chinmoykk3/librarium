import { useEffect, useState } from "react";

import MainLayout from "../layouts/MainLayout";

import ReportStats from "../components/reports/ReportStats";
import ReportFilters from "../components/reports/ReportFilters";
import ReportTable from "../components/reports/ReportTable";
import ExportButtons from "../components/reports/ExportButtons";
import ReportCharts from "../components/reports/ReportCharts";

import { getReports } from "../services/reportService";

function Reports() {
  const [reports, setReports] = useState(null);

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    try {
      const res = await getReports();
      setReports(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  if (!reports)
    return (
      <MainLayout>
        <div className="text-white text-xl">Loading...</div>
      </MainLayout>
    );

  return (
    <MainLayout>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-4xl font-bold text-white">Reports & Analytics</h1>

        <ExportButtons reports={reports} />
      </div>

      <ReportStats reports={reports} />

      <ReportCharts reports={reports} />
      <div className="mt-8">
        <ReportFilters />
      </div>

      <div className="mt-8">
        <ReportTable reports={reports} />
      </div>
    </MainLayout>
  );
}

export default Reports;
