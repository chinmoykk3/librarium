import { useEffect, useState } from "react";
import Swal from "sweetalert2";

import MainLayout from "../layouts/MainLayout";

import FineStats from "../components/fines/FineStats";
import FineTable from "../components/fines/FineTable";

import { getFines, payFine } from "../services/fineService";

function Fines() {
  const [fines, setFines] = useState([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    loadFines();
  }, []);

  const loadFines = async () => {
    try {
      const data = await getFines();
      setFines(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handlePay = async (id) => {
    try {
      await payFine(id);

      await Swal.fire({
        icon: "success",
        title: "Fine Paid Successfully",
        timer: 1500,
        showConfirmButton: false,
      });

      loadFines();
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Unable to pay fine",
      });
    }
  };

  const filteredFines = fines.filter((fine) => {
    const keyword = search.toLowerCase();

    return (
      fine.title.toLowerCase().includes(keyword) ||
      fine.full_name.toLowerCase().includes(keyword)
    );
  });

  return (
    <MainLayout>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-4xl font-bold text-white">Fine Management</h1>

        <input
          type="text"
          placeholder="🔍 Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-[#1F2937] text-white px-4 py-3 rounded-xl w-72 border border-gray-700 outline-none"
        />
      </div>

      <FineStats fines={filteredFines} />

      <FineTable fines={filteredFines} onPay={handlePay} />
    </MainLayout>
  );
}

export default Fines;
