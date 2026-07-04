import { useEffect, useState } from "react";
import { addMember, updateMember } from "../../services/memberService";
import { toast } from "react-toastify";

function MemberForm({ member, onSuccess }) {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    address: "",
    membership_type: "",
    join_date: "",
  });

  useEffect(() => {
    if (member) {
      setForm({
        full_name: member.full_name || "",
        email: member.email || "",
        phone: member.phone || "",
        address: member.address || "",
        membership_type: member.membership_type || "",
        join_date: member.join_date ? member.join_date.substring(0, 10) : "",
      });
    } else {
      setForm({
        full_name: "",
        email: "",
        phone: "",
        address: "",
        membership_type: "",
        join_date: "",
      });
    }
  }, [member]);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      if (member) {
        await updateMember(member.id, form);
        toast.success("Member Updated Successfully");
      } else {
        await addMember(form);
        toast.success("Member Added Successfully");
      }

      onSuccess();
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input
        name="full_name"
        placeholder="Full Name"
        value={form.full_name}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
        required
      />

      <input
        type="email"
        name="email"
        placeholder="Email"
        value={form.email}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
        required
      />

      <input
        name="phone"
        placeholder="Phone"
        value={form.phone}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <textarea
        name="address"
        placeholder="Address"
        value={form.address}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <select
        name="membership_type"
        value={form.membership_type}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      >
        <option value="">Select Membership</option>
        <option value="Student">Student</option>
        <option value="Faculty">Faculty</option>
        <option value="Premium">Premium</option>
      </select>

      <input
        type="date"
        name="join_date"
        value={form.join_date}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <button className="w-full bg-cyan-600 hover:bg-cyan-700 py-3 rounded-xl text-white">
        {member ? "Update Member" : "Save Member"}
      </button>
    </form>
  );
}

export default MemberForm;
