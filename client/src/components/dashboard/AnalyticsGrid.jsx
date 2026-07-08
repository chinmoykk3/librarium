import BorrowChart from "./BorrowChart";
import CategoryChart from "./CategoryChart";

function AnalyticsGrid({ dashboard }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-8">
      <BorrowChart data={dashboard.monthlyBorrowings || []} />
      <CategoryChart data={dashboard.booksByCategory || []} />
    </div>
  );
}

export default AnalyticsGrid;
