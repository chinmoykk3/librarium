import { useEffect, useState } from "react";
import {
  TbCircleCheck,
  TbAlertSquare,
  TbInfoCircle,
  TbCircleX,
} from "react-icons/tb";

function formatRelativeTime(createdAt, now) {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "Just now";
  if (now === null) return date.toLocaleDateString();

  const diff = Math.floor((now - date.getTime()) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;

  return `${Math.floor(diff / 86400)}d ago`;
}

function NotificationItem({ notification, onRead }) {
  const [now, setNow] = useState(null);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setTimeout(update, 0);
    const interval = setInterval(update, 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, []);

  const renderIcon = () => {
    switch (notification.type) {
      case "success":
        return (
          <TbCircleCheck
            size={16}
            strokeWidth={1.6}
            className="text-[#15803D] dark:text-[#34D399]"
          />
        );
      case "warning":
        return (
          <TbAlertSquare
            size={16}
            strokeWidth={1.6}
            className="text-[#B45309] dark:text-[#FBBF24]"
          />
        );
      case "danger":
        return (
          <TbCircleX
            size={16}
            strokeWidth={1.6}
            className="text-[#B91C1C] dark:text-[#F87171]"
          />
        );
      default:
        return (
          <TbInfoCircle
            size={16}
            strokeWidth={1.6}
            className="text-[#1D4ED8] dark:text-[#60A5FA]"
          />
        );
    }
  };

  return (
    <button
      type="button"
      onClick={() => onRead(notification.id)}
      className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-[var(--bg-elevated)] transition-colors text-left cursor-pointer ${
        !notification.is_read ? "bg-[var(--bg-subtle)]/40" : ""
      }`}
    >
      <div className="w-7 h-7 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 mt-0.5">
        {renderIcon()}
      </div>

      <div className="flex-1 min-w-0">
        <h3 className="text-[13px] font-medium text-[var(--text-primary)] leading-snug">
          {notification.title}
        </h3>

        <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 leading-snug">
          {notification.message}
        </p>

        <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-1 block">
          {formatRelativeTime(notification.created_at, now)}
        </span>
      </div>

      {!notification.is_read && (
        <span
          aria-label="Unread"
          className="w-1.5 h-1.5 rounded-[1px] bg-[#2563EB] mt-2 shrink-0"
        />
      )}
    </button>
  );
}

export default NotificationItem;
