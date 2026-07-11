import Card from "../common/Card";
import Badge from "../common/Badge";

import { BookOpen, UserRound, ArrowRight } from "lucide-react";

function RecentBorrowings({ borrowings = [] }) {
  return (
    <Card>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white">Recent Borrowings</h2>

          <p className="text-gray-400 text-sm">Latest borrowing activity</p>
        </div>

        <span className="bg-yellow-500/20 text-yellow-400 px-3 py-1 rounded-full text-sm">
          {borrowings.length} Records
        </span>
      </div>

      {borrowings.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12">
          <BookOpen size={48} className="text-gray-600 mb-3" />

          <p className="text-gray-400">No recent borrowings found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {borrowings.map((borrow, index) => (
            <div
              key={index}
              className="flex items-center justify-between bg-[#1F2937] rounded-xl p-4 hover:bg-[#273549] transition duration-300"
            >
              {/* Left */}
              <div className="flex items-center gap-4">
                {/* Book Icon */}
                <div className="w-12 h-12 rounded-xl bg-cyan-500/20 flex items-center justify-center">
                  <BookOpen className="text-cyan-400" size={22} />
                </div>

                {/* Borrow Info */}
                <div>
                  <h3 className="text-white font-semibold">{borrow.title}</h3>

                  <div className="flex items-center gap-2 mt-1">
                    <UserRound size={14} className="text-gray-400" />

                    <span className="text-gray-400 text-sm">
                      {borrow.full_name}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right */}
              <div className="flex items-center gap-3">
                <Badge color={borrow.status === "Issued" ? "yellow" : "green"}>
                  {borrow.status}
                </Badge>

                <ArrowRight size={18} className="text-gray-500" />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default RecentBorrowings;
