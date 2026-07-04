function BookModal({ open, title, children, onClose }) {
  if (!open) return null;

  return (
    <div
      className="
      fixed
      inset-0
      bg-black/70
      flex
      items-center
      justify-center
      z-50
      "
    >
      <div
        className="
        bg-[#111827]
        rounded-2xl
        w-full
        max-w-2xl
        p-8
        "
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-white">{title}</h2>

          <button onClick={onClose} className="text-white text-2xl">
            ✕
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

export default BookModal;
