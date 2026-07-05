import MainLayout from "../layouts/MainLayout";

function Reports() {
  return (
    <MainLayout>
      <h1 className="text-4xl font-bold text-white mb-8">Reports</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Books */}
        <div className="bg-[#111827] rounded-2xl p-6 shadow-lg">
          <h2 className="text-2xl text-white font-semibold mb-4">
            📚 Books Report
          </h2>

          <button className="w-full bg-red-600 hover:bg-red-700 py-3 rounded-xl text-white mb-3">
            Export PDF
          </button>

          <button className="w-full bg-green-600 hover:bg-green-700 py-3 rounded-xl text-white">
            Export Excel
          </button>
        </div>

        {/* Members */}
        <div className="bg-[#111827] rounded-2xl p-6 shadow-lg">
          <h2 className="text-2xl text-white font-semibold mb-4">
            👥 Members Report
          </h2>

          <button className="w-full bg-red-600 hover:bg-red-700 py-3 rounded-xl text-white mb-3">
            Export PDF
          </button>

          <button className="w-full bg-green-600 hover:bg-green-700 py-3 rounded-xl text-white">
            Export Excel
          </button>
        </div>

        {/* Borrowings */}
        <div className="bg-[#111827] rounded-2xl p-6 shadow-lg">
          <h2 className="text-2xl text-white font-semibold mb-4">
            📖 Borrowings Report
          </h2>

          <button className="w-full bg-red-600 hover:bg-red-700 py-3 rounded-xl text-white mb-3">
            Export PDF
          </button>

          <button className="w-full bg-green-600 hover:bg-green-700 py-3 rounded-xl text-white">
            Export Excel
          </button>
        </div>
      </div>
    </MainLayout>
  );
}

export default Reports;
