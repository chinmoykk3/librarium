import { useEffect, useState } from "react";
import axios from "axios";

import MainLayout from "../layouts/MainLayout";
import DashboardCard from "../components/cards/DashboardCard";

import { FaBook, FaUsers, FaExchangeAlt, FaClock } from "react-icons/fa";

function Dashboard() {
  const [stats, setStats] = useState({
    totalBooks: 0,
    totalMembers: 0,
    issuedBooks: 0,
    dueBooks: 0,
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const res = await axios.get("http://localhost:5000/api/dashboard");

      setStats(res.data);
    } catch (err) {
      console.log(err);
    }
  };

  return (
    <MainLayout>
      <div className="mb-8">
        <h2 className="text-4xl font-bold text-white">Dashboard</h2>

        <p className="text-gray-400 mt-2">
          Welcome to Librarium Management System
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <DashboardCard
          title="Total Books"
          value={stats.totalBooks}
          icon={<FaBook />}
          color="#06B6D4"
        />

        <DashboardCard
          title="Members"
          value={stats.totalMembers}
          icon={<FaUsers />}
          color="#3B82F6"
        />

        <DashboardCard
          title="Issued Books"
          value={stats.issuedBooks}
          icon={<FaExchangeAlt />}
          color="#10B981"
        />

        <DashboardCard
          title="Due Books"
          value={stats.dueBooks}
          icon={<FaClock />}
          color="#F59E0B"
        />
      </div>
    </MainLayout>
  );
}

export default Dashboard;
