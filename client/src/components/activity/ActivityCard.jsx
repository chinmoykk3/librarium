import { useCallback, useEffect, useState } from "react";
import { TbHistory, TbTrash } from "react-icons/tb";

import ActivityItem from "./ActivityItem";
import { getActivities, clearActivities } from "../../services/activityService";

function ActivityCard() {
  const [activities, setActivities] = useState([]);

  const loadActivities = useCallback(async () => {
    try {
      const data = await getActivities();
      setActivities(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const data = await getActivities();
        if (active) {
          setActivities(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchInitial();
    const interval = setInterval(fetchInitial, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleClear = async () => {
    if (!window.confirm("Clear all activities?")) return;

    await clearActivities();
    loadActivities();
  };

  return (
    <div className="bg-[var(--bg-surface)] rounded-[6px] border border-[var(--border-hairline)] overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2.5">
          <TbHistory
            size={18}
            strokeWidth={1.6}
            className="text-[var(--text-secondary)]"
          />
          <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Recent Activity
          </h2>
        </div>

        <button
          type="button"
          onClick={handleClear}
          className="h-8 px-2.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/30 flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <TbTrash size={14} strokeWidth={1.6} />
          <span>Clear</span>
        </button>
      </div>

      <div className="max-h-[480px] overflow-y-auto divide-y divide-[var(--border-hairline)]">
        {activities.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-[var(--text-muted)]">
            No recorded activity.
          </div>
        ) : (
          activities.map((activity) => (
            <ActivityItem key={activity.id} activity={activity} />
          ))
        )}
      </div>
    </div>
  );
}

export default ActivityCard;
