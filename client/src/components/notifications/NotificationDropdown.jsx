import { AlertTriangle, BookOpen, UserRound } from "lucide-react";

function NotificationDropdown({ notifications }) {
  const getIcon = (type) => {
    switch (type) {
      case "overdue":
        return <AlertTriangle className="text-red-400" size={18} />;

      case "stock":
        return <BookOpen className="text-yellow-400" size={18} />;

      default:
        return <UserRound className="text-cyan-400" size={18} />;
    }
  };

  return (
    <div className="absolute right-0 mt-3 w-96 bg-[#111827] border border-gray-800 rounded-2xl shadow-2xl z-50">
      <div className="p-5 border-b border-gray-800">
        <h2 className="text-white font-bold text-lg">Notifications</h2>
      </div>

      <div className="max-h-96 overflow-y-auto">
        {notifications.length === 0 ? (
          <p className="text-gray-400 p-5">No notifications</p>
        ) : (
          notifications.map((item, index) => (
            <div
              key={index}
              className="flex gap-3 p-4 border-b border-gray-800 hover:bg-[#1F2937]"
            >
              {getIcon(item.type)}

              <div>
                <h3 className="text-white font-medium">{item.title}</h3>

                <p className="text-gray-400 text-sm">{item.message}</p>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-4 text-center border-t border-gray-800">
        <button className="text-cyan-400 hover:underline">
          View All Notifications
        </button>
      </div>
    </div>
  );
}

export default NotificationDropdown;
