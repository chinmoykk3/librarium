import Card from "../common/Card";
import Badge from "../common/Badge";

function RecentBorrowings({ borrowings = [] }) {
  return (
    <Card>
      <h2 className="text-2xl font-bold text-white mb-5">Recent Borrowings</h2>

      {borrowings.length === 0 ? (
        <p className="text-gray-400">No borrowings found.</p>
      ) : (
        <div className="space-y-4">
          {borrowings.map((borrow, index) => (
            <div
              key={index}
              className="flex justify-between items-center border-b border-gray-700 pb-3"
            >
              <div>
                <h3 className="text-white font-semibold">{borrow.title}</h3>

                <p className="text-gray-400 text-sm">{borrow.full_name}</p>
              </div>

              <Badge color={borrow.status === "Issued" ? "yellow" : "green"}>
                {borrow.status}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default RecentBorrowings;
