import { useEffect, useState } from "react";
import { History, Trash2 } from "lucide-react";

import ActivityItem from "./ActivityItem";

import { getActivities, clearActivities } from "../../services/activityService";

function ActivityCard() {
  const [activities, setActivities] = useState([]);

  const loadActivities = async () => {
    try {
      const data = await getActivities();
      setActivities(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadActivities();

    const interval = setInterval(loadActivities, 5000);

    return () => clearInterval(interval);
  }, []);

  const handleClear = async () => {
    if (!window.confirm("Clear all activities?")) return;

    await clearActivities();
    loadActivities();
  };

  return (
    <div className="bg-[#111827] rounded-3xl border border-gray-800 shadow-xl">
      <div className="flex justify-between items-center px-6 py-5 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <History className="text-cyan-400" size={24} />

          <h2 className="text-white text-xl font-bold">Recent Activity</h2>
        </div>

        <button
          onClick={handleClear}
          className="text-red-400 hover:text-red-300 flex items-center gap-2"
        >
          <Trash2 size={18} />
          Clear
        </button>
      </div>

      <div className="max-h-[500px] overflow-y-auto px-6">
        {activities.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            No activity yet.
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
