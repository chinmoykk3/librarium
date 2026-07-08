function Card({ children, className = "" }) {
  return (
    <div
      className={`
        bg-[#111827]
        rounded-2xl
        shadow-lg
        p-6
        border
        border-gray-800
        ${className}
      `}
    >
      {children}
    </div>
  );
}

export default Card;
