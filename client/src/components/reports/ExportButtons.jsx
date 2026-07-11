import { exportExcel } from "../../utils/exportExcel";
import { exportPDF } from "../../utils/exportPDF";

function ExportButtons({ reports }) {
  return (
    <div className="flex gap-4">
      <button
        onClick={() => exportExcel(reports)}
        className="bg-green-600 hover:bg-green-700 px-5 py-3 rounded-xl text-white"
      >
        Export Excel
      </button>

      <button
        onClick={() => exportPDF(reports)}
        className="bg-red-600 hover:bg-red-700 px-5 py-3 rounded-xl text-white"
      >
        Export PDF
      </button>

      <button
        onClick={() => window.print()}
        className="bg-cyan-600 hover:bg-cyan-700 px-5 py-3 rounded-xl text-white"
      >
        Print
      </button>
    </div>
  );
}

export default ExportButtons;
