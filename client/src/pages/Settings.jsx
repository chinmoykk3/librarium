import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import {
  TbDeviceFloppy,
  TbCalendarEvent,
  TbPlus,
  TbTrash,
  TbBellRinging,
  TbHistory,
  TbChevronLeft,
  TbChevronRight,
  TbUserShield,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import { getAuditLogs } from "../services/activityService";
import {
  getSettings,
  updateSettings,
  getBranches,
  getHolidays,
  createHoliday,
  deleteHoliday,
  getAnnouncements,
  createAnnouncement,
  deleteAnnouncement,
  getAdminUsers,
  createAdminUser,
  updateAdminUserRole,
} from "../services/settingsService";

const AUDIT_LIMIT = 10;

function Settings() {
  const [form, setForm] = useState({
    library_name: "",
    library_email: "",
    library_phone: "",
    library_address: "",
    borrow_days: "",
    fine_per_day: "",
    max_books: "",
  });
  const [saving, setSaving] = useState(false);

  const [branches, setBranches] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [holidayForm, setHolidayForm] = useState({
    holiday_date: "",
    name: "",
    branch_id: "",
  });
  const [addingHoliday, setAddingHoliday] = useState(false);

  const [announcements, setAnnouncements] = useState([]);
  const [announcementForm, setAnnouncementForm] = useState({
    title: "",
    message: "",
    severity: "INFO",
    expires_at: "",
  });
  const [postingAnnouncement, setPostingAnnouncement] = useState(false);

  const [auditLogs, setAuditLogs] = useState([]);
  const [auditMeta, setAuditMeta] = useState(null);
  const [auditFilters, setAuditFilters] = useState({
    entity_type: "",
    action: "",
    page: 1,
  });

  const [staffUsers, setStaffUsers] = useState([]);
  const [staffForm, setStaffForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "LIBRARIAN",
  });
  const [creatingStaff, setCreatingStaff] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const [data, holidayRows, branchRows, announcementRows, userRows] =
          await Promise.all([
            getSettings(),
            getHolidays().catch(() => []),
            getBranches().catch(() => []),
            getAnnouncements().catch(() => []),
            getAdminUsers().catch(() => []),
          ]);

        if (!active) return;

        if (data) {
          setForm({
            library_name: data.library_name ?? "",
            library_email: data.library_email ?? "",
            library_phone: data.library_phone ?? "",
            library_address: data.library_address ?? "",
            borrow_days: data.borrow_days ?? "",
            fine_per_day: data.fine_per_day ?? "",
            max_books: data.max_books ?? "",
          });
        }
        setHolidays(Array.isArray(holidayRows) ? holidayRows : []);
        setBranches(Array.isArray(branchRows) ? branchRows : []);
        setAnnouncements(
          Array.isArray(announcementRows) ? announcementRows : []
        );
        setStaffUsers(Array.isArray(userRows) ? userRows : []);
      } catch (err) {
        console.error(err);
      }
    };

    fetchInitial();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const fetchAuditLogs = async () => {
      try {
        const params = {
          page: auditFilters.page,
          limit: AUDIT_LIMIT,
        };
        if (auditFilters.entity_type.trim()) {
          params.entity_type = auditFilters.entity_type.trim();
        }
        if (auditFilters.action.trim()) {
          params.action = auditFilters.action.trim();
        }

        const res = await getAuditLogs(params);
        if (!active) return;
        setAuditLogs(Array.isArray(res.items) ? res.items : []);
        setAuditMeta(res.meta || null);
      } catch {
        if (active) {
          setAuditLogs([]);
        }
      }
    };

    fetchAuditLogs();
    return () => {
      active = false;
    };
  }, [auditFilters]);

  const reloadHolidays = async () => {
    try {
      const rows = await getHolidays();
      setHolidays(Array.isArray(rows) ? rows : []);
    } catch {
      // Keep existing state on transient error
    }
  };

  const reloadAnnouncements = async () => {
    try {
      const rows = await getAnnouncements();
      setAnnouncements(Array.isArray(rows) ? rows : []);
    } catch {
      // Keep existing state on transient error
    }
  };

  const handleChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await updateSettings(form);

      Swal.fire({
        icon: "success",
        title: "Settings Updated",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Failed to Update",
        text: extractErrorMessage(err, "Unable to update system settings."),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    if (!holidayForm.holiday_date || !holidayForm.name.trim()) {
      toast.error("Holiday date and name are required");
      return;
    }

    try {
      setAddingHoliday(true);
      const payload = {
        holiday_date: holidayForm.holiday_date,
        name: holidayForm.name.trim(),
        branch_id: holidayForm.branch_id
          ? Number(holidayForm.branch_id)
          : null,
      };
      await createHoliday(payload);
      setHolidayForm({ holiday_date: "", name: "", branch_id: "" });
      toast.success("Holiday added to circulation calendar");
      await reloadHolidays();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to add holiday"));
    } finally {
      setAddingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (holiday) => {
    try {
      await deleteHoliday(holiday.id);
      toast.success("Holiday removed");
      await reloadHolidays();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to remove holiday"));
    }
  };

  const handlePostAnnouncement = async (e) => {
    e.preventDefault();
    if (!announcementForm.title.trim() || !announcementForm.message.trim()) {
      toast.error("Announcement title and message are required");
      return;
    }

    try {
      setPostingAnnouncement(true);
      const payload = {
        title: announcementForm.title.trim(),
        message: announcementForm.message.trim(),
        severity: announcementForm.severity,
      };
      if (announcementForm.expires_at) {
        payload.expires_at = announcementForm.expires_at;
      }
      await createAnnouncement(payload);
      setAnnouncementForm({
        title: "",
        message: "",
        severity: "INFO",
        expires_at: "",
      });
      toast.success("Announcement published");
      await reloadAnnouncements();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to publish announcement"));
    } finally {
      setPostingAnnouncement(false);
    }
  };

  const handleDeleteAnnouncement = async (item) => {
    try {
      await deleteAnnouncement(item.id);
      toast.success("Announcement removed");
      await reloadAnnouncements();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to delete announcement"));
    }
  };

  const reloadStaffUsers = async () => {
    try {
      const rows = await getAdminUsers();
      setStaffUsers(Array.isArray(rows) ? rows : []);
    } catch {
      // Keep existing state on error
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    if (
      !staffForm.full_name.trim() ||
      !staffForm.email.trim() ||
      !staffForm.password
    ) {
      toast.error("Name, email, and initial password are required");
      return;
    }

    try {
      setCreatingStaff(true);
      await createAdminUser({
        full_name: staffForm.full_name.trim(),
        email: staffForm.email.trim(),
        password: staffForm.password,
        role: staffForm.role,
      });
      setStaffForm({
        full_name: "",
        email: "",
        password: "",
        role: "LIBRARIAN",
      });
      toast.success("Staff account created");
      await reloadStaffUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to create staff account"));
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    try {
      await updateAdminUserRole(userId, nextRole);
      toast.success("User role updated");
      await reloadStaffUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to update user role"));
    }
  };

  const getBranchLabel = (branchId) => {
    if (!branchId) return "All Branches";
    const found = branches.find((b) => Number(b.id) === Number(branchId));
    return found ? `${found.name} (${found.code})` : `Branch #${branchId}`;
  };

  const auditTotalPages = Math.max(
    1,
    auditMeta?.totalPages ?? Math.ceil((auditMeta?.total ?? auditLogs.length) / AUDIT_LIMIT)
  );

  return (
    <MainLayout>
      <div className="max-w-[960px] space-y-6">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            System Settings &amp; Administration
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Configure institutional identity, circulation policy, holidays, announcements, and review immutable audit logs.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden divide-y divide-[var(--border-hairline)]"
        >
          {/* Section 1: Institution Details */}
          <section className="p-6">
            <div className="mb-5">
              <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Institution Details
              </h2>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Official library identification displayed on notices and printed
                reports.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="settings-library-name"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Library Name
                </label>
                <input
                  id="settings-library-name"
                  name="library_name"
                  value={form.library_name}
                  onChange={handleChange}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-library-email"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Email
                </label>
                <input
                  id="settings-library-email"
                  type="email"
                  name="library_email"
                  value={form.library_email}
                  onChange={handleChange}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-library-phone"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Phone
                </label>
                <input
                  id="settings-library-phone"
                  name="library_phone"
                  value={form.library_phone}
                  onChange={handleChange}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="settings-library-address"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Address
                </label>
                <textarea
                  id="settings-library-address"
                  rows={3}
                  name="library_address"
                  value={form.library_address}
                  onChange={handleChange}
                  className="w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Circulation Policy */}
          <section className="p-6">
            <div className="mb-5">
              <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Circulation Policy
              </h2>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Standard loan periods, overdue penalty accrual, and patron
                borrowing caps.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="settings-borrow-days"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Borrow Window Days
                </label>
                <input
                  id="settings-borrow-days"
                  type="number"
                  min="1"
                  name="borrow_days"
                  value={form.borrow_days}
                  onChange={handleChange}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-fine-per-day"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Daily Fine Rate (&#8377;)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-[var(--text-muted)]">
                    &#8377;
                  </span>
                  <input
                    id="settings-fine-per-day"
                    type="number"
                    min="0"
                    step="0.5"
                    name="fine_per_day"
                    value={form.fine_per_day}
                    onChange={handleChange}
                    className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none pl-7 pr-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="settings-max-books"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Max Concurrent Books
                </label>
                <input
                  id="settings-max-books"
                  type="number"
                  min="1"
                  name="max_books"
                  value={form.max_books}
                  onChange={handleChange}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)] transition-colors"
                />
              </div>
            </div>
          </section>

          <div className="px-6 py-4 bg-[var(--bg-elevated)] flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] dark:bg-[#2563EB] hover:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <TbDeviceFloppy size={16} strokeWidth={1.6} />
              <span>{saving ? "Saving..." : "Save Settings"}</span>
            </button>
          </div>
        </form>

        {/* Section 3: Holidays Management */}
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="p-6 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <TbCalendarEvent
                size={18}
                strokeWidth={1.6}
                className="text-[var(--text-secondary)]"
              />
              <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Library Holidays
              </h2>
            </div>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              Closed dates are automatically skipped when computing loan due dates and overdue fine days.
            </p>

            <form
              onSubmit={handleAddHoliday}
              className="mt-4 grid grid-cols-1 sm:grid-cols-[170px_1fr_180px_auto] gap-3 items-end"
            >
              <div>
                <label
                  htmlFor="holiday-date"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Date
                </label>
                <input
                  id="holiday-date"
                  type="date"
                  required
                  value={holidayForm.holiday_date}
                  onChange={(e) =>
                    setHolidayForm((prev) => ({
                      ...prev,
                      holiday_date: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="holiday-name"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Holiday Description
                </label>
                <input
                  id="holiday-name"
                  type="text"
                  required
                  placeholder="e.g. Republic Day"
                  value={holidayForm.name}
                  onChange={(e) =>
                    setHolidayForm((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="holiday-branch"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Branch Scope
                </label>
                <select
                  id="holiday-branch"
                  value={holidayForm.branch_id}
                  onChange={(e) =>
                    setHolidayForm((prev) => ({
                      ...prev,
                      branch_id: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                >
                  <option value="">All Branches</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name} ({branch.code})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={addingHoliday}
                className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <TbPlus size={16} strokeWidth={1.6} />
                <span>{addingHoliday ? "Adding..." : "Add Holiday"}</span>
              </button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Holiday Name</th>
                  <th className="px-4 py-2">Scope</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {holidays.length === 0 ? (
                  <tr>
                    <td
                      colSpan="4"
                      className="px-4 py-8 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No holidays configured. Sundays are automatically excluded.
                    </td>
                  </tr>
                ) : (
                  holidays.map((holiday) => (
                    <tr
                      key={holiday.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                        {holiday.holiday_date
                          ? String(holiday.holiday_date).slice(0, 10)
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-[13px] font-medium text-[var(--text-primary)]">
                        {holiday.name}
                      </td>
                      <td className="px-4 py-2.5 text-[12px] text-[var(--text-secondary)]">
                        <span className="rounded-[2px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          {getBranchLabel(holiday.branch_id)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(holiday)}
                          aria-label={`Delete holiday ${holiday.name}`}
                          className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 transition-colors cursor-pointer"
                        >
                          <TbTrash size={15} strokeWidth={1.6} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 4: Announcements Manager */}
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="p-6 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <TbBellRinging
                size={18}
                strokeWidth={1.6}
                className="text-[var(--text-secondary)]"
              />
              <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Institutional Announcements
              </h2>
            </div>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              Publish operational notices (exam hours, maintenance windows, closures) across the console banner.
            </p>

            <form
              onSubmit={handlePostAnnouncement}
              className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4">
                <label
                  htmlFor="announcement-title"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Title
                </label>
                <input
                  id="announcement-title"
                  type="text"
                  required
                  placeholder="e.g. Exam Week Extended Hours"
                  value={announcementForm.title}
                  onChange={(e) =>
                    setAnnouncementForm((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="announcement-severity"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Severity
                </label>
                <select
                  id="announcement-severity"
                  value={announcementForm.severity}
                  onChange={(e) =>
                    setAnnouncementForm((prev) => ({
                      ...prev,
                      severity: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                >
                  <option value="INFO">INFO</option>
                  <option value="WARNING">WARNING</option>
                  <option value="URGENT">URGENT</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="announcement-expires"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Expires (Optional)
                </label>
                <input
                  id="announcement-expires"
                  type="date"
                  value={announcementForm.expires_at}
                  onChange={(e) =>
                    setAnnouncementForm((prev) => ({
                      ...prev,
                      expires_at: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-9">
                <label
                  htmlFor="announcement-message"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Message
                </label>
                <input
                  id="announcement-message"
                  type="text"
                  required
                  placeholder="Reading hall remains open until 22:00 through Friday."
                  value={announcementForm.message}
                  onChange={(e) =>
                    setAnnouncementForm((prev) => ({
                      ...prev,
                      message: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={postingAnnouncement}
                  className="h-9 w-full px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <TbPlus size={16} strokeWidth={1.6} />
                  <span>{postingAnnouncement ? "Posting..." : "Publish"}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Title &amp; Message</th>
                  <th className="px-4 py-2">Severity</th>
                  <th className="px-4 py-2">Expires</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {announcements.length === 0 ? (
                  <tr>
                    <td
                      colSpan="4"
                      className="px-4 py-8 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No active institutional announcements.
                    </td>
                  </tr>
                ) : (
                  announcements.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <div className="text-[13px] font-medium text-[var(--text-primary)]">
                          {item.title}
                        </div>
                        <div className="text-[12px] text-[var(--text-secondary)]">
                          {item.message || item.body}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          {item.severity || item.type || "INFO"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {item.expires_at
                          ? String(item.expires_at).slice(0, 10)
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnouncement(item)}
                          aria-label={`Delete announcement ${item.title}`}
                          className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 transition-colors cursor-pointer"
                        >
                          <TbTrash size={15} strokeWidth={1.6} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 5: Immutable Audit Log Viewer */}
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="p-6 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <TbHistory
                  size={18}
                  strokeWidth={1.6}
                  className="text-[var(--text-secondary)]"
                />
                <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Audit Log Viewer
                </h2>
              </div>
              <p className="text-[12px] text-[var(--text-muted)] mt-1">
                Append-only operational trail across catalog, circulation, fines, and configuration changes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Entity (e.g. books, fines)"
                value={auditFilters.entity_type}
                onChange={(e) =>
                  setAuditFilters((prev) => ({
                    ...prev,
                    entity_type: e.target.value,
                    page: 1,
                  }))
                }
                className="h-8 w-44 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
              />
              <input
                type="text"
                placeholder="Action (e.g. BOOK_ISSUED)"
                value={auditFilters.action}
                onChange={(e) =>
                  setAuditFilters((prev) => ({
                    ...prev,
                    action: e.target.value,
                    page: 1,
                  }))
                }
                className="h-8 w-44 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-2.5 font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Timestamp</th>
                  <th className="px-4 py-2">Action</th>
                  <th className="px-4 py-2">Entity</th>
                  <th className="px-4 py-2">Actor</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan="4"
                      className="px-4 py-8 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No audit log entries match the current filter.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {entry.created_at
                          ? String(entry.created_at)
                              .replace("T", " ")
                              .slice(0, 19)
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-primary)]">
                        <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {entry.entity_type} #{entry.entity_id}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-secondary)]">
                        {entry.actor_role || "System"}{" "}
                        {entry.actor_user_id ? `(#${entry.actor_user_id})` : ""}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 bg-[var(--bg-elevated)] border-t border-[var(--border-hairline)] flex items-center justify-between">
            <button
              type="button"
              disabled={auditFilters.page <= 1}
              onClick={() =>
                setAuditFilters((prev) => ({
                  ...prev,
                  page: Math.max(1, prev.page - 1),
                }))
              }
              className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <TbChevronLeft size={14} strokeWidth={1.6} />
              <span>Previous</span>
            </button>

            <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
              Page {auditFilters.page} of {auditTotalPages}
            </span>

            <button
              type="button"
              disabled={auditFilters.page >= auditTotalPages}
              onClick={() =>
                setAuditFilters((prev) => ({
                  ...prev,
                  page: Math.min(auditTotalPages, prev.page + 1),
                }))
              }
              className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <span>Next</span>
              <TbChevronRight size={14} strokeWidth={1.6} />
            </button>
          </div>
        </section>

        {/* Section 6: Staff & Users Role Manager */}
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="p-6 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <TbUserShield
                size={18}
                strokeWidth={1.6}
                className="text-[var(--text-secondary)]"
              />
              <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Staff &amp; User Role Manager
              </h2>
            </div>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              Provision institutional accounts and manage RBAC role assignments.
            </p>

            <form
              onSubmit={handleCreateStaff}
              className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-3">
                <label
                  htmlFor="staff-name"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Full Name
                </label>
                <input
                  id="staff-name"
                  type="text"
                  required
                  placeholder="Librarian name"
                  value={staffForm.full_name}
                  onChange={(e) =>
                    setStaffForm((prev) => ({
                      ...prev,
                      full_name: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="staff-email"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Email
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  placeholder="staff@librarium.edu"
                  value={staffForm.email}
                  onChange={(e) =>
                    setStaffForm((prev) => ({
                      ...prev,
                      email: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="staff-password"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Password
                </label>
                <input
                  id="staff-password"
                  type="password"
                  required
                  minLength={6}
                  placeholder="Min 6 chars"
                  value={staffForm.password}
                  onChange={(e) =>
                    setStaffForm((prev) => ({
                      ...prev,
                      password: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="staff-role"
                  className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                >
                  Role
                </label>
                <select
                  id="staff-role"
                  value={staffForm.role}
                  onChange={(e) =>
                    setStaffForm((prev) => ({
                      ...prev,
                      role: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-2.5 text-[12px] font-mono text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                >
                  <option value="Admin">Admin</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  <option value="LIBRARIAN">LIBRARIAN</option>
                  <option value="ASSISTANT">ASSISTANT</option>
                  <option value="FACULTY">FACULTY</option>
                  <option value="Student">Student</option>
                </select>
              </div>

              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={creatingStaff}
                  className="h-9 w-full px-3 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <TbPlus size={15} strokeWidth={1.6} />
                  <span>{creatingStaff ? "Adding..." : "Create"}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Name</th>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Assigned Role</th>
                </tr>
              </thead>
              <tbody>
                {staffUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan="4"
                      className="px-4 py-8 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No accounts returned (Admin privileges required).
                    </td>
                  </tr>
                ) : (
                  staffUsers.map((account) => (
                    <tr
                      key={account.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 text-[13px] font-medium text-[var(--text-primary)]">
                        {account.full_name || account.name || "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-secondary)]">
                        {account.email}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        <span className="rounded-[2px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          {account.status || "ACTIVE"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <select
                          aria-label={`Role for ${account.email}`}
                          value={account.role || "Student"}
                          onChange={(e) =>
                            handleRoleChange(account.id, e.target.value)
                          }
                          className="h-8 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-2 font-mono text-[11px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                        >
                          <option value="Admin">Admin</option>
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                          <option value="LIBRARIAN">LIBRARIAN</option>
                          <option value="ASSISTANT">ASSISTANT</option>
                          <option value="FACULTY">FACULTY</option>
                          <option value="Student">Student</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </MainLayout>
  );
}

export default Settings;
