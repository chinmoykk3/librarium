import Swal from "sweetalert2";

function FineTable({ fines, onPay }) {
  const handlePay = async (fine) => {
    const result = await Swal.fire({
      title: "Pay Fine?",
      text: `Receive ₹${fine.fine} from ${fine.full_name}?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Pay",
      confirmButtonColor: "#0891b2",
    });

    if (result.isConfirmed) {
      onPay(fine.id);
    }
  };

  return (
    <div className="bg-[#111827] rounded-2xl overflow-hidden shadow-lg">
      <table className="w-full text-white">
        <thead className="bg-[#1F2937]">
          <tr>
            <th className="p-4 text-left">Book</th>
            <th className="p-4 text-left">Member</th>
            <th className="p-4 text-center">Late Days</th>
            <th className="p-4 text-center">Fine</th>
            <th className="p-4 text-center">Status</th>
            <th className="p-4 text-center">Action</th>
          </tr>
        </thead>

        <tbody>
          {fines.length === 0 ? (
            <tr>
              <td colSpan="6" className="text-center p-8 text-gray-400">
                No fines found
              </td>
            </tr>
          ) : (
            fines.map((fine) => (
              <tr
                key={fine.id}
                className="border-t border-gray-700 hover:bg-[#1F2937]"
              >
                <td className="p-4">{fine.title}</td>

                <td className="p-4">{fine.full_name}</td>

                <td className="text-center">{fine.late_days}</td>

                <td className="text-center font-bold text-red-400">
                  ₹{fine.fine}
                </td>

                <td className="text-center">
                  {fine.fine_paid ? (
                    <span className="bg-green-600 px-3 py-1 rounded-full text-sm">
                      Paid
                    </span>
                  ) : (
                    <span className="bg-yellow-600 px-3 py-1 rounded-full text-sm">
                      Pending
                    </span>
                  )}
                </td>

                <td className="text-center">
                  {!fine.fine_paid ? (
                    <button
                      onClick={() => handlePay(fine)}
                      className="bg-cyan-600 hover:bg-cyan-700 px-4 py-2 rounded"
                    >
                      Pay
                    </button>
                  ) : (
                    <span className="text-green-400">Completed</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default FineTable;
