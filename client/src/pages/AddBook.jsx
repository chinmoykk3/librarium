import { useNavigate } from "react-router-dom";
import { TbArrowLeft } from "react-icons/tb";
import MainLayout from "../layouts/MainLayout";
import BookForm from "../components/books/BookForm";

export default function AddBook() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <div className="max-w-2xl">
        <button
          type="button"
          onClick={() => navigate("/books")}
          className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1.5 mb-4 transition-colors"
        >
          <TbArrowLeft size={15} strokeWidth={1.6} />
          <span>Back to Catalog Holdings</span>
        </button>

        <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] mb-1">
          Add Catalog Holding
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)] mb-6">
          Register a new monograph or volume into institutional inventory
        </p>

        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-6">
          <BookForm onSuccess={() => navigate("/books")} />
        </div>
      </div>
    </MainLayout>
  );
}
