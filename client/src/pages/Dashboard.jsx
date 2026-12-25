import { useEffect, useState } from "react";

import MainLayout from "../layouts/MainLayout";

import DashboardHeader from "../components/dashboard/DashboardHeader";
import StatsGrid from "../components/dashboard/StatsGrid";
import ActivityHeatmap from "../components/dashboard/ActivityHeatmap";
import AnalyticsGrid from "../components/dashboard/AnalyticsGrid";
import QuickActions from "../components/dashboard/QuickActions";
import RecentBooks from "../components/dashboard/RecentBooks";
import RecentMembers from "../components/dashboard/RecentMembers";
import RecentBorrowings from "../components/dashboard/RecentBorrowings";
import MostBorrowedBooks from "../components/dashboard/MostBorrowedBooks";
import OverdueBooks from "../components/dashboard/OverdueBooks";

import Loader from "../components/common/Loader";
import { useAuth } from "../context/AuthContext";
import { getStoredUser, isAdminUser } from "../utils/roles";

import { getDashboard } from "../services/dashboardService";

function Dashboard() {
  const auth = useAuth();
  const isAdmin = isAdminUser(getStoredUser(auth?.user));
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

      <StatsGrid dashboard={dashboard} isAdmin={isAdmin} />

      <ActivityHeatmap data={dashboard.dailyActivity || []} isAdmin={isAdmin} />

      <AnalyticsGrid dashboard={dashboard} />

      <div className={`grid grid-cols-1 ${isAdmin ? "xl:grid-cols-2" : ""} gap-6 mt-6`}>
        <RecentBooks books={dashboard.recentBooks} />
        {isAdmin && <RecentMembers members={dashboard.recentMembers} />}
      </div>

      {isAdmin && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-6">
          <RecentBorrowings borrowings={dashboard.recentBorrowings} />
          <QuickActions />
        </div>
      )}

      <div className={`grid grid-cols-1 ${isAdmin ? "xl:grid-cols-2" : ""} gap-6 mt-6`}>
        <MostBorrowedBooks books={dashboard.mostBorrowedBooks} />
        {isAdmin && <OverdueBooks books={dashboard.overdueList} />}
      </div>
    </MainLayout>
  );
}

export default Dashboard;
