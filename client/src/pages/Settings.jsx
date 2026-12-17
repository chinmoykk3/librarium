import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { TbDeviceFloppy } from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";
import { getSettings, updateSettings } from "../services/settingsService";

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

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const data = await getSettings();
        if (active && data) {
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
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-[880px]">
        <div className="mb-6">
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            System Settings
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Configure institutional identity and circulation ledger parameters.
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
      </div>
    </MainLayout>
  );
}

export default Settings;
