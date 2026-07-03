import { Routes, Route } from "react-router-dom";

import Login from "../pages/Login";
import Dashboard from "../pages/Dashboard";
import Books from "../pages/Books";
import Members from "../pages/Members";
import Borrowings from "../pages/Borrowings";
import AddBook from "../pages/AddBook";
import EditBook from "../pages/EditBook";
import AddMember from "../pages/AddMember";
import EditMember from "../pages/EditMember";
import IssueBook from "../pages/IssueBook";

import AdminRoute from "./AdminRoute";

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />

      <Route path="/dashboard" element={<Dashboard />} />

      <Route path="/books" element={<Books />} />

      <Route
        path="/add-book"
        element={
          <AdminRoute>
            <AddBook />
          </AdminRoute>
        }
      />

      <Route
        path="/books/edit/:id"
        element={
          <AdminRoute>
            <EditBook />
          </AdminRoute>
        }
      />

      <Route path="/members" element={<Members />} />

      <Route
        path="/add-member"
        element={
          <AdminRoute>
            <AddMember />
          </AdminRoute>
        }
      />

      <Route
        path="/members/edit/:id"
        element={
          <AdminRoute>
            <EditMember />
          </AdminRoute>
        }
      />

      <Route path="/borrowings" element={<Borrowings />} />

      <Route
        path="/issue-book"
        element={
          <AdminRoute>
            <IssueBook />
          </AdminRoute>
        }
      />
    </Routes>
  );
}

export default AppRoutes;
