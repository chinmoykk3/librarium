function ReportTable({ reports }) {
  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden">
      <table className="w-full text-white">
        <thead className="bg-[#1F2937]">
          <tr>
            <th className="p-4">Report</th>

            <th className="p-4">Value</th>
          </tr>
        </thead>

        <tbody>
          <tr>
            <td className="p-4">Books</td>
            <td>{reports.totalBooks}</td>
          </tr>

          <tr>
            <td className="p-4">Members</td>
            <td>{reports.totalMembers}</td>
          </tr>

          <tr>
            <td className="p-4">Issued</td>
            <td>{reports.issuedBooks}</td>
          </tr>

          <tr>
            <td className="p-4">Returned</td>
            <td>{reports.returnedBooks}</td>
          </tr>

          <tr>
            <td className="p-4">Overdue</td>
            <td>{reports.overdueBooks}</td>
          </tr>

          <tr>
            <td className="p-4">Categories</td>
            <td>{reports.totalCategories}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default ReportTable;
