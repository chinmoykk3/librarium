import { useEffect, useState } from "react";
import Swal from "sweetalert2";

import MainLayout from "../layouts/MainLayout";
import { getProfile, updateProfile } from "../services/profileService";

function Profile() {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    role: "",
  });

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const data = await getProfile();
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
    }
  };

  return (
    <MainLayout>
      <div className="max-w-3xl mx-auto">
        <div className="bg-[#111827] rounded-2xl p-8">
          <div className="flex items-center gap-6 mb-8">
            <div className="w-24 h-24 rounded-full bg-cyan-600 flex items-center justify-center text-4xl font-bold text-white">
              {form.full_name?.charAt(0)}
            </div>

            <div>
              <h1 className="text-3xl font-bold text-white">
                {form.full_name}
              </h1>

              <p className="text-gray-400">{form.role}</p>
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <label className="text-gray-400">Full Name</label>

              <input
                name="full_name"
                value={form.full_name}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Email</label>

              <input
                value={form.email}
                disabled
                className="w-full mt-2 bg-[#374151] text-gray-400 rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Phone</label>

              <input
                name="phone"
                value={form.phone || ""}
                onChange={handleChange}
                className="w-full mt-2 bg-[#1F2937] text-white rounded-xl p-3"
              />
            </div>

            <div>
              <label className="text-gray-400">Role</label>

              <input
                value={form.role}
                disabled
                className="w-full mt-2 bg-[#374151] text-gray-400 rounded-xl p-3"
              />
            </div>

            <button
              onClick={handleSave}
              className="bg-cyan-600 hover:bg-cyan-700 text-white px-8 py-3 rounded-xl"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

export default Profile;
