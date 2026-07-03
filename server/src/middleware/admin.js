const auth = require("./auth");

const admin = (req, res, next) => {
  auth(req, res, () => {

    if (req.user.role !== "Admin") {
      return res.status(403).json({
        message: "Admin Access Only"
      });
    }

    next();

  });
};

module.exports = admin;