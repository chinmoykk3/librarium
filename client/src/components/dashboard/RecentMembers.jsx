import Card from "../common/Card";
import { UserRound, Crown, ArrowRight } from "lucide-react";

function RecentMembers({ members = [] }) {
  return (
    <Card>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white">Recent Members</h2>

          <p className="text-gray-400 text-sm">
            Newly registered library members
          </p>
        </div>

        <span className="bg-green-500/20 text-green-400 px-3 py-1 rounded-full text-sm">
          {members.length} Members
        </span>
      </div>

      {members.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12">
          <UserRound size={48} className="text-gray-600 mb-3" />

          <p className="text-gray-400">No recent members found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {members.map((member, index) => (
            <div
              key={index}
              className="flex items-center justify-between bg-[#1F2937] rounded-xl p-4 hover:bg-[#273549] transition duration-300"
            >
              {/* Left */}
              <div className="flex items-center gap-4">
                {/* Avatar */}
                <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center">
                  <UserRound className="text-green-400" size={22} />
                </div>

                {/* Details */}
                <div>
                  <h3 className="text-white font-semibold">
                    {member.full_name}
                  </h3>

                  <div className="flex items-center gap-2 mt-1">
                    <Crown size={14} className="text-yellow-400" />

                    <span className="text-gray-400 text-sm">
                      {member.membership_type}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Arrow */}
              <ArrowRight size={18} className="text-gray-500" />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default RecentMembers;
