function BorrowTable({ borrowings, onReturn }) {
  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden shadow-lg">
      <table className="w-full text-white">
        <thead className="bg-[#1F2937]">
          <tr>
            <th className="p-4 text-left">Book</th>
            <th className="p-4 text-left">Member</th>
            <th className="p-4 text-center">Issue Date</th>
            <th className="p-4 text-center">Due Date</th>
            <th className="p-4 text-center">Status</th>
            <th className="p-4 text-center">Action</th>
          </tr>
        </thead>

        <tbody>
          {borrowings.length === 0 ? (
            <tr>
              <td colSpan="6" className="text-center p-8 text-gray-400">
                No Borrowings Found
              </td>
            </tr>
          ) : (
            borrowings.map((borrow) => (
              <tr
                key={borrow.id}
                className="border-t border-gray-700 hover:bg-[#1F2937]"
              >
                {/* Book */}
                <td className="p-4 font-semibold">{borrow.title}</td>

                {/* Member */}
                <td className="p-4">{borrow.full_name}</td>

                {/* Issue Date */}
                <td className="p-4 text-center">
                  {borrow.issue_date ? borrow.issue_date.split("T")[0] : "-"}
                </td>

                {/* Due Date */}
                <td className="p-4 text-center">
                  {borrow.due_date ? borrow.due_date.split("T")[0] : "-"}
                </td>

                {/* Status */}
                <td className="p-4 text-center">
                  {borrow.status === "Issued" ? (
                    <span className="bg-yellow-500 text-white px-3 py-1 rounded-full text-sm">
                      Issued
                    </span>
                  ) : (
                    <span className="bg-green-600 text-white px-3 py-1 rounded-full text-sm">
                      Returned
                    </span>
                  )}
                </td>

                {/* Action */}
                <td className="p-4 text-center">
                  {borrow.status === "Issued" ? (
                    <button
                      onClick={() => onReturn(borrow.id)}
                      className="bg-cyan-600 hover:bg-cyan-700 px-4 py-2 rounded text-white"
                    >
                      Return
                    </button>
                  ) : (
                    <span className="text-green-400 font-semibold">
                      ✓ Completed
                    </span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default BorrowTable;
