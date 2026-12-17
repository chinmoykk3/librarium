import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { TbSearch } from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";

import FineStats from "../components/fines/FineStats";
import FineTable from "../components/fines/FineTable";

import { getFines, payFine } from "../services/fineService";

function Fines() {
  const [fines, setFines] = useState([]);
  const [search, setSearch] = useState("");

  const loadFines = async () => {
    try {
      const data = await getFines();
      setFines(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchFines = async () => {
      try {
        const data = await getFines();
        if (!ignore) {
          setFines(data);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchFines();

    return () => {
      ignore = true;
    };
  }, []);

  const handlePay = async (id) => {
    try {
      await payFine(id);

      await Swal.fire({
        icon: "success",
        title: "Payment Recorded",
        timer: 1500,
        showConfirmButton: false,
      });

      loadFines();
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Unable to record payment",
      });
    }
  };

  const filteredFines = fines.filter((fine) => {
    const keyword = search.toLowerCase();

    return (
      (fine.title || "").toLowerCase().includes(keyword) ||
      (fine.full_name || "").toLowerCase().includes(keyword)
    );
  });

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Fine Ledger
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Overdue penalty assessments, collection status, and payment receipts
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <TbSearch
            size={16}
            strokeWidth={1.6}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by book or member..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      <FineStats fines={filteredFines} />

      <FineTable fines={filteredFines} onPay={handlePay} />
    </MainLayout>
  );
}

export default Fines;
