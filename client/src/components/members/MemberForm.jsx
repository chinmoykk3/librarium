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
      // eslint-disable-next-line react-hooks/set-state-in-effect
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

  const inputClass =
    "h-9 w-full px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]";

  const labelClass =
    "block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelClass} htmlFor="member-full-name">
            Full Name
          </label>
          <input
            id="member-full-name"
            name="full_name"
            placeholder="Patron full name"
            value={form.full_name}
            onChange={handleChange}
            className={inputClass}
            required
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="member-email">
            Email Address
          </label>
          <input
            id="member-email"
            type="email"
            name="email"
            placeholder="patron@institution.edu"
            value={form.email}
            onChange={handleChange}
            className={inputClass}
            required
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="member-phone">
            Phone Number
          </label>
          <input
            id="member-phone"
            name="phone"
            placeholder="+91 98765 43210"
            value={form.phone}
            onChange={handleChange}
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="member-type">
            Membership Type
          </label>
          <select
            id="member-type"
            name="membership_type"
            value={form.membership_type}
            onChange={handleChange}
            className={inputClass}
          >
            <option value="">Select Membership</option>
            <option value="Student">Student</option>
            <option value="Faculty">Faculty</option>
            <option value="Standard">Standard</option>
            <option value="Premium">Premium</option>
          </select>
        </div>

        <div>
          <label className={labelClass} htmlFor="member-join-date">
            Join Date
          </label>
          <input
            id="member-join-date"
            type="date"
            name="join_date"
            value={form.join_date}
            onChange={handleChange}
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>

        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="member-address">
            Mailing Address
          </label>
          <textarea
            id="member-address"
            name="address"
            rows={2}
            placeholder="Street, department, or residential address"
            value={form.address}
            onChange={handleChange}
            className="w-full px-3 py-2 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-[var(--border-hairline)] flex justify-end">
        <button
          type="submit"
          className="h-9 px-5 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors"
        >
          {member ? "Update Member" : "Save Member"}
        </button>
      </div>
    </form>
  );
}

export default MemberForm;
