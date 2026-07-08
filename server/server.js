require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();

// Routes
const reportRoutes = require("./src/routes/reportRoutes");

app.use(cors());

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Upload Folder
app.use("/uploads", express.static(path.join(__dirname, "src/uploads")));

// API Routes
app.use("/api/auth", require("./src/routes/authRoutes"));
app.use("/api/books", require("./src/routes/bookRoutes"));
app.use("/api/members", require("./src/routes/memberRoutes"));
app.use("/api/borrowings", require("./src/routes/borrowRoutes"));
app.use("/api/dashboard", require("./src/routes/dashboardRoutes"));
app.use("/api/reports", reportRoutes);

// Home
app.get("/", (req, res) => {
  res.send("Librarium API Running 🚀");
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
