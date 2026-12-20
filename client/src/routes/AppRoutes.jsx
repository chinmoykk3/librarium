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
import Reports from "../pages/Reports";
import Fines from "../pages/Fines";
import Settings from "../pages/Settings";
import Profile from "../pages/Profile";
import Opac from "../pages/Opac";
import Acquisitions from "../pages/Acquisitions";
import Audits from "../pages/Audits";
import IdCards from "../pages/IdCards";
import Transfers from "../pages/Transfers";
import Automations from "../pages/Automations";
import Procurement from "../pages/Procurement";
import Spaces from "../pages/Spaces";
import Events from "../pages/Events";
import Ecosystem from "../pages/Ecosystem";

import PrivateRoute from "./PrivateRoute";
import AdminRoute from "./AdminRoute";
import BookPublic from "../pages/BookPublic";

function AppRoutes() {
  return (
    <Routes>
      {/* Login */}
      <Route path="/" element={<Login />} />

      {/* Public OPAC & Catalog Holding */}
      <Route path="/opac" element={<Opac />} />
      <Route path="/book/:id" element={<BookPublic />} />

      {/* Dashboard */}
      <Route
        path="/dashboard"
        element={
          <PrivateRoute>
            <Dashboard />
          </PrivateRoute>
        }
      />

      {/* Books */}
      <Route
        path="/books"
        element={
          <PrivateRoute>
            <Books />
          </PrivateRoute>
        }
      />

      {/* Add Book */}
      <Route
        path="/add-book"
        element={
          <AdminRoute>
            <AddBook />
          </AdminRoute>
        }
      />

      {/* Edit Book */}
      <Route
        path="/books/edit/:id"
        element={
          <AdminRoute>
            <EditBook />
          </AdminRoute>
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

      {/* ID Cards & Desk Scanner */}
      <Route
        path="/id-cards"
        element={
          <PrivateRoute>
            <IdCards />
          </PrivateRoute>
        }
      />

      {/* Add Member */}
      <Route
        path="/add-member"
        element={
          <AdminRoute>
            <AddMember />
          </AdminRoute>
        }
      />

      {/* Edit Member */}
      <Route
        path="/members/edit/:id"
        element={
          <AdminRoute>
            <EditMember />
          </AdminRoute>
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

      {/* Inter-Branch Transfers */}
      <Route
        path="/transfers"
        element={
          <PrivateRoute>
            <Transfers />
          </PrivateRoute>
        }
      />

      {/* Automation & Templates */}
      <Route
        path="/automations"
        element={
          <PrivateRoute>
            <Automations />
          </PrivateRoute>
        }
      />

      {/* Procurement, Vendors, Budgets & Serials */}
      <Route
        path="/procurement"
        element={
          <PrivateRoute>
            <Procurement />
          </PrivateRoute>
        }
      />

      {/* Study Spaces & Equipment */}
      <Route
        path="/spaces"
        element={
          <PrivateRoute>
            <Spaces />
          </PrivateRoute>
        }
      />

      {/* Events & Reading Lists */}
      <Route
        path="/events"
        element={
          <PrivateRoute>
            <Events />
          </PrivateRoute>
        }
      />

      {/* Ecosystem, Standards & Governance */}
      <Route
        path="/ecosystem"
        element={
          <PrivateRoute>
            <Ecosystem />
          </PrivateRoute>
        }
      />

      {/* Issue Book */}
      <Route
        path="/issue-book"
        element={
          <AdminRoute>
            <IssueBook />
          </AdminRoute>
        }
      />

      {/* Reports */}
      <Route
        path="/reports"
        element={
          <PrivateRoute>
            <Reports />
          </PrivateRoute>
        }
      />

      {/* Fines */}
      <Route
        path="/fines"
        element={
          <PrivateRoute>
            <Fines />
          </PrivateRoute>
        }
      />

      {/* Settings */}
      <Route
        path="/settings"
        element={
          <PrivateRoute>
            <Settings />
          </PrivateRoute>
        }
      />

      {/* Profile */}
      <Route
        path="/profile"
        element={
          <PrivateRoute>
            <Profile />
          </PrivateRoute>
        }
      />

      {/* Acquisitions / Book Suggestions */}
      <Route
        path="/acquisitions"
        element={
          <PrivateRoute>
            <Acquisitions />
          </PrivateRoute>
        }
      />

      {/* Inventory Stocktake Audits */}
      <Route
        path="/audits"
        element={
          <AdminRoute>
            <Audits />
          </AdminRoute>
        }
      />
    </Routes>
  );
}

export default AppRoutes;
