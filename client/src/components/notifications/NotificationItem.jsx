import { CheckCircle, AlertTriangle, Info, XCircle } from "lucide-react";

function NotificationItem({ notification, onRead }) {
  const icon = () => {
    switch (notification.type) {
      case "success":
        return <CheckCircle className="text-green-400" size={20} />;

      case "warning":
        return <AlertTriangle className="text-yellow-400" size={20} />;

      case "danger":
        return <XCircle className="text-red-400" size={20} />;

      default:
        return <Info className="text-cyan-400" size={20} />;
    }
  };

  const timeAgo = () => {
    const date = new Date(notification.created_at);
    const diff = Math.floor((Date.now() - date) / 1000);

    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;

    return `${Math.floor(diff / 86400)} day ago`;
  };

  return (
    <button
      onClick={() => onRead(notification.id)}
      className={`w-full flex gap-4 px-5 py-4 hover:bg-[#1F2937] transition text-left ${
        !notification.is_read ? "bg-[#172033]" : ""
      }`}
    >
      <div>{icon()}</div>

      <div className="flex-1">
        <h3 className="text-white font-semibold">{notification.title}</h3>

        <p className="text-gray-400 text-sm mt-1">{notification.message}</p>

        <span className="text-xs text-gray-500 mt-2 block">{timeAgo()}</span>
      </div>

      {!notification.is_read && (
        <div className="w-2 h-2 rounded-full bg-cyan-400 mt-2" />
      )}
    </button>
  );
}

export default NotificationItem;
