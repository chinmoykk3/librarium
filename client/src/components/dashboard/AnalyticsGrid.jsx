import BorrowChart from "./BorrowChart";
import CategoryChart from "./CategoryChart";
import { TrendingUp } from "lucide-react";

function AnalyticsGrid({ dashboard }) {
  return (
    <div className="mt-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <TrendingUp className="text-cyan-400" size={28} />

        <div>
          <h2 className="text-2xl font-bold text-white">Library Analytics</h2>

          <p className="text-gray-400">
            Monitor borrowing trends and book distribution
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-[#111827] rounded-2xl border border-gray-800 shadow-lg p-5 hover:border-cyan-500 transition duration-300">
          <BorrowChart data={dashboard?.monthlyBorrowings || []} />
        </div>

        <div className="bg-[#111827] rounded-2xl border border-gray-800 shadow-lg p-5 hover:border-cyan-500 transition duration-300">
          <CategoryChart data={dashboard?.booksByCategory || []} />
        </div>
      </div>
    </div>
  );
}

export default AnalyticsGrid;
