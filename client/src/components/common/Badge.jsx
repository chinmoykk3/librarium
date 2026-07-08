function Badge({ children, color = "gray" }) {
  const colors = {
    green: "bg-green-600",
    red: "bg-red-600",
    yellow: "bg-yellow-500",
    blue: "bg-cyan-600",
    gray: "bg-gray-600",
  };

  return (
    <span
      className={`${colors[color]} text-white px-3 py-1 rounded-full text-sm`}
    >
      {children}
    </span>
  );
}

export default Badge;
