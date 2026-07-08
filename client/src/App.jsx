import { Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Books from "./pages/Books";
import Members from "./pages/Members";
import Borrowings from "./pages/Borrowings";

import PrivateRoute from "./routes/PrivateRoute";
import Reports from "./pages/Reports";

function App() {
  return (
    <Routes>
      {/* Login */}
      <Route path="/" element={<Login />} />

      {/* Dashboard */}
      <Route
        path="/dashboard"
        element={
          <PrivateRoute>
            <Dashboard />
          </PrivateRoute>
        }
      />
      <Route path="/reports" element={<Reports />} />
      {/* Books */}
      <Route
        path="/books"
        element={
          <PrivateRoute>
            <Books />
          </PrivateRoute>
        }
      />

      {/* Members */}
      <Route
        path="/members"
        element={
          <PrivateRoute>
            <Members />
          </PrivateRoute>
        }
      />

      {/* Borrowings */}
      <Route
        path="/borrowings"
        element={
          <PrivateRoute>
            <Borrowings />
          </PrivateRoute>
        }
      />
      <Route path="/reports" element={<Reports />} />

      {/* Redirect unknown routes */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
