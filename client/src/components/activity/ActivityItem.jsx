import {
  TbBook2,
  TbUsers,
  TbArrowsExchange,
  TbCurrencyRupee,
} from "react-icons/tb";

function ActivityItem({ activity }) {
  const getIcon = () => {
    switch (activity.type) {
      case "book":
        return (
          <TbBook2
            size={16}
            strokeWidth={1.6}
            className="text-[#1D4ED8] dark:text-[#60A5FA]"
          />
        );
      case "member":
        return (
          <TbUsers
            size={16}
            strokeWidth={1.6}
            className="text-[#15803D] dark:text-[#34D399]"
          />
        );
      case "borrow":
        return (
          <TbArrowsExchange
            size={16}
            strokeWidth={1.6}
            className="text-[#B45309] dark:text-[#FBBF24]"
          />
        );
      case "fine":
        return (
          <TbCurrencyRupee
            size={16}
            strokeWidth={1.6}
            className="text-[#B91C1C] dark:text-[#F87171]"
          />
        );
      default:
        return (
          <TbBook2
            size={16}
            strokeWidth={1.6}
            className="text-[var(--text-secondary)]"
          />
        );
    }
  };

  return (
    <div className="flex items-start gap-3 px-5 py-3.5 hover:bg-[var(--bg-elevated)]/60 transition-colors">
      <div className="w-8 h-8 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 mt-0.5">
        {getIcon()}
      </div>

      <div className="flex-1 min-w-0">
        <h4 className="text-[13px] font-medium text-[var(--text-primary)]">
          {activity.title}
        </h4>

        <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
          {activity.message}
        </p>

        <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-1 block">
          {new Date(activity.created_at).toLocaleString()}
        </span>
      </div>
    </div>
  );
}

export default ActivityItem;
