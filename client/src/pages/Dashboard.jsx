import { useEffect, useState } from "react";

import MainLayout from "../layouts/MainLayout";

import DashboardHeader from "../components/dashboard/DashboardHeader";
import StatsGrid from "../components/dashboard/StatsGrid";
import AnalyticsGrid from "../components/dashboard/AnalyticsGrid";
import QuickActions from "../components/dashboard/QuickActions";
import RecentBooks from "../components/dashboard/RecentBooks";
import RecentMembers from "../components/dashboard/RecentMembers";
import RecentBorrowings from "../components/dashboard/RecentBorrowings";
import MostBorrowedBooks from "../components/dashboard/MostBorrowedBooks";
import OverdueBooks from "../components/dashboard/OverdueBooks";

import Loader from "../components/common/Loader";

import { getDashboard } from "../services/dashboardService";

function Dashboard() {
  const [dashboard, setDashboard] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const loadDashboard = async () => {
      try {
        const data = await getDashboard();
        if (!cancelled) {
          setDashboard(data);
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!dashboard) {
    return (
      <MainLayout>
        <Loader />
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <DashboardHeader />

      <StatsGrid dashboard={dashboard} />

      <AnalyticsGrid dashboard={dashboard} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-6">
        <RecentBooks books={dashboard.recentBooks} />
        <RecentMembers members={dashboard.recentMembers} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-6">
        <RecentBorrowings borrowings={dashboard.recentBorrowings} />
        <QuickActions />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-6">
        <MostBorrowedBooks books={dashboard.mostBorrowedBooks} />
        <OverdueBooks books={dashboard.overdueList} />
      </div>
    </MainLayout>
  );
}

export default Dashboard;
