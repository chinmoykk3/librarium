import { TbChartBar } from "react-icons/tb";
import BorrowChart from "./BorrowChart";
import CategoryChart from "./CategoryChart";
import SegmentBar from "./SegmentBar";

function AnalyticsGrid({ dashboard }) {
  return (
    <section className="mt-7 space-y-6">
      <div className="flex items-center gap-2.5">
        <TbChartBar
          size={18}
          strokeWidth={1.6}
          className="text-[var(--text-secondary)] shrink-0"
        />
        <div>
          <h2 className="font-head text-[18px] leading-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Analytical Ledger
          </h2>
          <p className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
            Collection proportions, monthly borrowing cadence, and category distribution
          </p>
        </div>
      </div>

      <SegmentBar data={dashboard?.booksByCategory || []} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <BorrowChart data={dashboard?.monthlyBorrowings || []} />
        <CategoryChart data={dashboard?.booksByCategory || []} />
      </div>
    </section>
  );
}

export default AnalyticsGrid;
