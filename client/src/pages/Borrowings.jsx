import { useEffect, useState } from "react";
import Swal from "sweetalert2";

import MainLayout from "../layouts/MainLayout";

import BorrowTable from "../components/borrowings/BorrowTable";
import BorrowModal from "../components/borrowings/BorrowModal";
import BorrowForm from "../components/borrowings/BorrowForm";

import { getBorrowings, returnBook } from "../services/borrowService";

function Borrowings() {
  const [borrowings, setBorrowings] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    loadBorrowings();
  }, []);

  // ==========================
  // Load Borrowings
  // ==========================
  const loadBorrowings = async () => {
    try {
      const res = await getBorrowings();
      setBorrowings(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  // ==========================
  // Return Book
  // ==========================
  const handleReturn = async (id) => {
    const result = await Swal.fire({
      title: "Return Book?",
      text: "Confirm this book has been returned.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Return",
      confirmButtonColor: "#0891b2",
      cancelButtonColor: "#6b7280",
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
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-4xl font-bold text-white">Borrowings</h1>

        <button
          onClick={() => setOpen(true)}
          className="bg-cyan-600 hover:bg-cyan-700 px-5 py-3 rounded-xl text-white"
        >
          + Issue Book
        </button>
      </div>

      {/* Borrow Table */}
      <BorrowTable borrowings={borrowings} onReturn={handleReturn} />

      {/* Issue Book Modal */}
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
