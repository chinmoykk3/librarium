import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { TbDeviceFloppy, TbBell } from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";
import { getProfile, updateProfile } from "../services/profileService";
import {
  getMyNotificationPreferences,
  updateMyNotificationPreferences,
} from "../services/phase2Service";

function getMonogram(name) {
  if (!name) return "OP";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Profile() {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    role: "",
  });
  const [saving, setSaving] = useState(false);
  const [prefs, setPrefs] = useState({
    in_app_enabled: true,
    email_enabled: true,
    due_reminders: true,
    overdue_alerts: true,
    hold_alerts: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadProfile = async () => {
    try {
      const data = await getProfile();
      if (data) {
        setForm({
          full_name: data.full_name || "",
          email: data.email || "",
          phone: data.phone || "",
          role: data.role || "",
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const [data, prefsData] = await Promise.all([
          getProfile(),
          getMyNotificationPreferences().catch(() => null),
        ]);
        if (active && data) {
          setForm({
            full_name: data.full_name || "",
            email: data.email || "",
            phone: data.phone || "",
            role: data.role || "",
          });
        }
        if (active && prefsData) {
          setPrefs({
            in_app_enabled: Boolean(prefsData.in_app_enabled),
            email_enabled: Boolean(prefsData.email_enabled),
            due_reminders: Boolean(prefsData.due_reminders),
            overdue_alerts: Boolean(prefsData.overdue_alerts),
            hold_alerts: Boolean(prefsData.hold_alerts),
          });
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchInitial();
    return () => {
      active = false;
    };
  }, []);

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
      await updateProfile({
        full_name: form.full_name,
        phone: form.phone,
      });

      Swal.fire({
        icon: "success",
        title: "Profile Updated",
        timer: 1500,
        showConfirmButton: false,
      });

      loadProfile();
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Update Failed",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    try {
      setSavingPrefs(true);
      await updateMyNotificationPreferences(prefs);
      Swal.fire({
        icon: "success",
        title: "Notification Preferences Saved",
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error(err);
      Swal.fire({ icon: "error", title: "Unable to save preferences" });
    } finally {
      setSavingPrefs(false);
    }
  };

  const displayRole =
    form.role === "Admin" ? "Administrator" : form.role || "Operator";

  return (
    <MainLayout>
      <div className="max-w-[760px]">
        <div className="mb-6">
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Operator Profile
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Account identity and editable contact details for the operations
            console.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden"
        >
          {/* Identity Header */}
          <div className="px-6 py-5 border-b border-[var(--border-hairline)] flex items-center gap-4">
            <div className="w-16 h-16 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center font-mono text-[20px] font-semibold text-[var(--text-primary)] shrink-0">
              {getMonogram(form.full_name)}
            </div>

            <div className="min-w-0">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)] truncate">
                {form.full_name || "Unassigned Operator"}
              </h2>

              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <span className="w-1.5 h-1.5 rounded-[1px] bg-[#2563EB]" />
                  <span>{displayRole}</span>
                </span>

                {form.email && (
                  <span className="font-mono text-[12px] text-[var(--text-muted)]">
                    {form.email}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Contact & Account Fields */}
          <div className="p-6 space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="profile-full-name"
                  name="full_name"
                  value={form.full_name}
                  onChange={handleChange}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="profile-phone"
                  name="phone"
                  value={form.phone || ""}
                  onChange={handleChange}
                  placeholder="+91 00000 00000"
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] outline-none px-3 font-mono text-[13px] tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="profile-email"
                  value={form.email || ""}
                  disabled
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3 text-[14px] text-[var(--text-muted)] cursor-not-allowed"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-role"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Assigned Role
                </label>
                <input
                  id="profile-role"
                  value={displayRole}
                  disabled
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3 text-[14px] text-[var(--text-muted)] cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-[var(--bg-elevated)] border-t border-[var(--border-hairline)] flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] dark:bg-[#2563EB] hover:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <TbDeviceFloppy size={16} strokeWidth={1.6} />
              <span>{saving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>

        {/* Notification Preferences */}
        <form
          onSubmit={handleSavePrefs}
          className="mt-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center gap-2">
            <TbBell size={18} strokeWidth={1.6} className="text-[var(--text-secondary)]" />
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Notification Channel Preferences
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Configure automated due-date, overdue, and hold pickup alerts.
              </p>
            </div>
          </div>

          <div className="p-6 grid sm:grid-cols-2 gap-3 text-[13px] text-[var(--text-primary)]">
            {[
              { key: "in_app_enabled", label: "In-App Console Notifications" },
              { key: "email_enabled", label: "Email Notifications" },
              { key: "due_reminders", label: "Due-Date Reminders (T-3 / T-1)" },
              { key: "overdue_alerts", label: "Overdue Escalation Alerts" },
              { key: "hold_alerts", label: "Hold Ready & Expiry Alerts" },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2.5 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(prefs[item.key])}
                  onChange={(e) =>
                    setPrefs((prev) => ({
                      ...prev,
                      [item.key]: e.target.checked,
                    }))
                  }
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="px-6 py-3.5 bg-[var(--bg-elevated)] border-t border-[var(--border-hairline)] flex justify-end">
            <button
              type="submit"
              disabled={savingPrefs}
              className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <TbDeviceFloppy size={16} strokeWidth={1.6} />
              <span>{savingPrefs ? "Saving..." : "Save Preferences"}</span>
            </button>
          </div>
        </form>
      </div>
    </MainLayout>
  );
}

export default Profile;
