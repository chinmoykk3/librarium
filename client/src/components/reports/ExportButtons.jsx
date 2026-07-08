function ExportButtons() {
  return (
    <div className="flex gap-4">
      <button className="bg-green-600 hover:bg-green-700 px-5 py-3 rounded-xl text-white">
        Export Excel
      </button>

      <button className="bg-red-600 hover:bg-red-700 px-5 py-3 rounded-xl text-white">
        Export PDF
      </button>

      <button className="bg-cyan-600 hover:bg-cyan-700 px-5 py-3 rounded-xl text-white">
        Print
      </button>
    </div>
  );
}

export default ExportButtons;
