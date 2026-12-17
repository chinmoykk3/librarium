import { TbChartBar } from "react-icons/tb";
import BorrowChart from "./BorrowChart";
import CategoryChart from "./CategoryChart";

function AnalyticsGrid({ dashboard }) {
  return (
    <section className="mt-6">
      <div className="flex items-center gap-2.5 mb-4">
        <TbChartBar
          size={18}
          strokeWidth={1.6}
          className="text-[var(--text-secondary)] shrink-0"
        />
        <div>
          <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Analytical Ledger
          </h2>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
            Monthly borrowing volume and catalog distribution by category
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <BorrowChart data={dashboard?.monthlyBorrowings || []} />
        <CategoryChart data={dashboard?.booksByCategory || []} />
      </div>
    </section>
  );
}

export default AnalyticsGrid;
