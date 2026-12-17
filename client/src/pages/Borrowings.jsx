import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { TbPlus } from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";

import BorrowTable from "../components/borrowings/BorrowTable";
import BorrowModal from "../components/borrowings/BorrowModal";
import BorrowForm from "../components/borrowings/BorrowForm";

import { getBorrowings, returnBook } from "../services/borrowService";

function Borrowings() {
  const [borrowings, setBorrowings] = useState([]);
  const [open, setOpen] = useState(false);

  const loadBorrowings = async () => {
    try {
      const res = await getBorrowings();
      setBorrowings(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchBorrowings = async () => {
      try {
        const res = await getBorrowings();
        if (!ignore) {
          setBorrowings(res.data);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchBorrowings();

    return () => {
      ignore = true;
    };
  }, []);

  const handleReturn = async (id) => {
    const result = await Swal.fire({
      title: "Return Book?",
      text: "Confirm this book has been returned.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Mark Returned",
      confirmButtonColor: "#1D4ED8",
      cancelButtonColor: "#475569",
    });

    if (!result.isConfirmed) return;

    try {
      await returnBook(id);

      await Swal.fire({
        icon: "success",
        title: "Book Returned",
        timer: 1500,
        showConfirmButton: false,
      });

      loadBorrowings();
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Unable to return book.",
      });
    }
  };

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Circulation Ledger
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Active book loans, due schedules, and return check-ins
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <TbPlus size={16} strokeWidth={1.6} />
          <span>Issue Book</span>
        </button>
      </div>

      <BorrowTable borrowings={borrowings} onReturn={handleReturn} />

      <BorrowModal
        open={open}
        title="Issue Book"
        onClose={() => setOpen(false)}
      >
        <BorrowForm
          onSuccess={() => {
            setOpen(false);
            loadBorrowings();
          }}
        />
      </BorrowModal>
    </MainLayout>
  );
}

export default Borrowings;
