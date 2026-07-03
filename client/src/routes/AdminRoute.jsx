import { Navigate } from "react-router-dom";

function AdminRoute({ children }) {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  if (!token) {
    return <Navigate to="/" />;
  }

  if (role !== "Admin") {
    return <Navigate to="/dashboard" />;
  }

  return children;
}

export default AdminRoute;
