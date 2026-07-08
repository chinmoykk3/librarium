function Input({ ...props }) {
  return (
    <input
      {...props}
      className="
        w-full
        bg-[#1F2937]
        border
        border-gray-700
        rounded-xl
        px-4
        py-3
        text-white
        outline-none
        focus:border-cyan-500
      "
    />
  );
}

export default Input;
