import { Navigate } from "react-router-dom";
import { getStoredUser, isAdminUser } from "../utils/roles";

function AdminRoute({ children }) {
  const token = localStorage.getItem("token");
  const user = getStoredUser();

  if (!token || !user) {
    return <Navigate to="/" replace />;
  }

  if (!isAdminUser(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default AdminRoute;
