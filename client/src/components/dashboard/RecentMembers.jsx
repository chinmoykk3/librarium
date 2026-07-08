import Card from "../common/Card";

function RecentMembers({ members = [] }) {
  return (
    <Card>
      <h2 className="text-2xl font-bold text-white mb-5">Recent Members</h2>

      {members.length === 0 ? (
        <p className="text-gray-400">No members found.</p>
      ) : (
        <div className="space-y-4">
          {members.map((member, index) => (
            <div
              key={index}
              className="flex justify-between border-b border-gray-700 pb-3"
            >
              <div>
                <h3 className="text-white font-semibold">{member.full_name}</h3>

                <p className="text-gray-400 text-sm">
                  {member.membership_type}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default RecentMembers;
