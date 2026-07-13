const service = require("../services/activityService");

// ==========================
// Get Activities
// ==========================
exports.getActivities = async (req, res) => {
  try {
    const activities = await service.getActivities();
    res.json(activities);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};

// ==========================
// Add Activity
// ==========================
exports.addActivity = async (req, res) => {
  try {
    await service.addActivity(req.body);

    res.json({
      success: true,
      message: "Activity Added",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};

// ==========================
// Clear Activities
// ==========================
exports.clearActivities = async (req, res) => {
  try {
    await service.clearActivities();

    res.json({
      success: true,
      message: "Activities Cleared",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};
