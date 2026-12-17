import { useNavigate } from "react-router-dom";
import { TbArrowLeft } from "react-icons/tb";
import MainLayout from "../layouts/MainLayout";
import BorrowForm from "../components/borrowings/BorrowForm";

export default function IssueBook() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <div className="max-w-xl">
        <button
          type="button"
          onClick={() => navigate("/borrowings")}
          className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1.5 mb-4 transition-colors"
        >
          <TbArrowLeft size={15} strokeWidth={1.6} />
          <span>Back to Circulation Ledger</span>
        </button>

        <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] mb-1">
          Issue Circulation Loan
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)] mb-6">
          Assign an available catalog holding to a registered member
        </p>

        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-6">
          <BorrowForm onSuccess={() => navigate("/borrowings")} />
        </div>
      </div>
    </MainLayout>
  );
}
