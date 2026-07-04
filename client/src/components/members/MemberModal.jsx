function MemberModal({ open, onClose, title, children }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-[#111827] rounded-2xl w-full max-w-xl p-8 relative">
        <button
          onClick={onClose}
          className="absolute right-5 top-4 text-3xl text-white"
        >
          ×
        </button>

        <h2 className="text-3xl text-white font-bold mb-6">{title}</h2>

        {children}
      </div>
    </div>
  );
}

export default MemberModal;
