function MemberTable({ members, onEdit, onDelete }) {
  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden shadow-lg">
      <table className="w-full text-white">
        <thead className="bg-[#1F2937]">
          <tr>
            <th className="p-4 text-left">Name</th>
            <th className="p-4 text-left">Email</th>
            <th className="p-4 text-left">Phone</th>
            <th className="p-4 text-left">Membership</th>
            <th className="p-4 text-left">Join Date</th>
            <th className="p-4 text-center">Actions</th>
          </tr>
        </thead>

        <tbody>
          {members.length === 0 ? (
            <tr>
              <td colSpan="6" className="text-center p-8 text-gray-400">
                No Members Found
              </td>
            </tr>
          ) : (
            members.map((member) => (
              <tr
                key={member.id}
                className="border-t border-gray-700 hover:bg-[#1F2937]"
              >
                <td className="p-4">{member.full_name}</td>

                <td className="p-4">{member.email}</td>

                <td className="p-4">{member.phone}</td>

                <td className="p-4">{member.membership_type || "-"}</td>

                <td className="p-4">
                  {member.join_date ? member.join_date.substring(0, 10) : "-"}
                </td>

                <td className="p-4 text-center space-x-2">
                  <button
                    onClick={() => onEdit(member)}
                    className="bg-yellow-500 hover:bg-yellow-600 px-3 py-1 rounded"
                  >
                    Edit
                  </button>

                  <button
                    onClick={() => onDelete(member)}
                    className="bg-red-600 hover:bg-red-700 px-3 py-1 rounded"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default MemberTable;
