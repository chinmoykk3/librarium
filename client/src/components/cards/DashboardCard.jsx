import { motion } from "framer-motion";

function DashboardCard({ title, value, icon, color }) {
  return (
    <motion.div
      whileHover={{
        y: -5,
      }}
      className="
      rounded-2xl
      bg-[#111827]
      border
      border-cyan-500/20
      p-6
      shadow-lg
      "
    >
      <div className="flex justify-between items-center">
        <div>
          <p className="text-gray-400">{title}</p>

          <h2 className="text-4xl font-bold mt-2 text-white">{value}</h2>
        </div>

        <div
          className="
          h-16
          w-16
          rounded-2xl
          flex
          items-center
          justify-center
          text-3xl
          "
          style={{
            background: color,
          }}
        >
          {icon}
        </div>
      </div>
    </motion.div>
  );
}

export default DashboardCard;
