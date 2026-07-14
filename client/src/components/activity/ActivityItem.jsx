import { BookOpen, Users, Repeat, DollarSign } from "lucide-react";

function ActivityItem({ activity }) {
  const getIcon = () => {
    switch (activity.type) {
      case "book":
        return <BookOpen size={18} className="text-cyan-400" />;

      case "member":
        return <Users size={18} className="text-green-400" />;

      case "borrow":
        return <Repeat size={18} className="text-yellow-400" />;

      case "fine":
        return <DollarSign size={18} className="text-red-400" />;

      default:
        return <BookOpen size={18} className="text-cyan-400" />;
    }
  };

  return (
    <div className="flex items-start gap-4 py-4 border-b border-gray-800">
      <div className="w-10 h-10 rounded-xl bg-[#1F2937] flex items-center justify-center">
        {getIcon()}
      </div>

      <div className="flex-1">
        <h4 className="text-white font-semibold">{activity.title}</h4>

        <p className="text-gray-400 text-sm">{activity.message}</p>

        <span className="text-xs text-gray-500">
          {new Date(activity.created_at).toLocaleString()}
        </span>
      </div>
    </div>
  );
}

export default ActivityItem;
