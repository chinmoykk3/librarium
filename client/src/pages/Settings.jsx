import { useEffect, useState } from "react";
import Swal from "sweetalert2";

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

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await getSettings();
      setForm(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSave = async () => {
    try {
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
    }
  };

  return (
    <MainLayout>
      <div className="max-w-4xl mx-auto">
        <div className="bg-[#111827] rounded-2xl p-8">
          <h1 className="text-4xl font-bold text-white mb-8">
            Library Settings
          </h1>

          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <label className="text-gray-400">Library Name</label>

              <input
                name="library_name"
                value={form.library_name}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Library Email</label>

              <input
                name="library_email"
                value={form.library_email}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Phone</label>

              <input
                name="library_phone"
                value={form.library_phone}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Borrow Days</label>

              <input
                type="number"
                name="borrow_days"
                value={form.borrow_days}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Fine Per Day</label>

              <input
                type="number"
                name="fine_per_day"
                value={form.fine_per_day}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Maximum Books</label>

              <input
                type="number"
                name="max_books"
                value={form.max_books}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>
          </div>

          <div className="mt-6">
            <label className="text-gray-400">Library Address</label>

            <textarea
              rows="4"
              name="library_address"
              value={form.library_address}
              onChange={handleChange}
              className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
            />
          </div>

          <button
            onClick={handleSave}
            className="mt-8 bg-cyan-600 hover:bg-cyan-700 text-white px-8 py-3 rounded-xl"
          >
            Save Settings
          </button>
        </div>
      </div>
    </MainLayout>
  );
}

export default Settings;
