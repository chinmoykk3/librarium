import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { extractErrorMessage } from "../../api/axios";
import {
  addMemberV1,
  updateMemberV1,
  getMembershipTiers,
} from "../../services/memberService";

const FALLBACK_TIERS = [
  { id: null, code: "STUDENT", name: "Student" },
  { id: null, code: "FACULTY", name: "Faculty" },
  { id: null, code: "STANDARD", name: "Standard" },
  { id: null, code: "ALUMNI", name: "Alumni" },
  { id: null, code: "PUBLIC", name: "Public" },
];

function createInitialForm(member) {
  if (!member) {
    return {
      full_name: "",
      email: "",
      phone: "",
      address: "",
      membership_type: "",
      tier_id: "",
      department: "",
      join_date: "",
    };
  }
  return {
    full_name: member.full_name || "",
    email: member.email || "",
    phone: member.phone || "",
    address: member.address || "",
    membership_type: member.membership_type || member.tier_name || "",
    tier_id: member.tier_id ? String(member.tier_id) : "",
    department: member.department || "",
    join_date: member.join_date ? String(member.join_date).substring(0, 10) : "",
  };
}

function MemberForm({ member, onSuccess }) {
  const [tiers, setTiers] = useState(FALLBACK_TIERS);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(() => createInitialForm(member));

  useEffect(() => {
    let active = true;

    const loadTiers = async () => {
      try {
        const data = await getMembershipTiers();
        if (active && Array.isArray(data) && data.length > 0) {
          setTiers(data);
        }
      } catch {
        // Keep fallback tiers if endpoint unavailable
      }
    };

    loadTiers();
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

  const handleTierChange = (e) => {
    const val = e.target.value;
    const matched = tiers.find(
      (t) =>
        String(t.id ?? "") === val ||
        t.name === val ||
        t.code === val
    );
    setForm((prev) => ({
      ...prev,
      tier_id: matched?.id ? String(matched.id) : "",
      membership_type: matched ? matched.name : val,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSubmitting(true);
      const payload = {
        full_name: form.full_name,
        email: form.email,
        phone: form.phone,
        address: form.address,
        membership_type: form.membership_type,
        join_date: form.join_date,
      };
      if (form.tier_id) {
        payload.tier_id = Number(form.tier_id);
      }
      if (form.department.trim()) {
        payload.department = form.department.trim();
      }

      if (member) {
        await updateMemberV1(member.id, payload);
        toast.success("Member Updated Successfully");
      } else {
        await addMemberV1(payload);
        toast.success("Member Added Successfully");
      }

      onSuccess();
    } catch (err) {
      console.error(err);
      toast.error(extractErrorMessage(err, "Unable to save member record"));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedTierValue =
    form.tier_id ||
    tiers.find(
      (t) =>
        t.name === form.membership_type ||
        t.code === form.membership_type
    )?.id?.toString() ||
    form.membership_type;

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
          <label className={labelClass} htmlFor="member-tier">
            Membership Tier
          </label>
          <select
            id="member-tier"
            value={selectedTierValue}
            onChange={handleTierChange}
            className={inputClass}
          >
            <option value="">Select Membership Tier</option>
            {tiers.map((tier) => {
              const optionValue = tier.id ? String(tier.id) : tier.name;
              const limitLabel = tier.max_active_loans
                ? ` (${tier.max_active_loans} books · ${tier.loan_days}d)`
                : "";
              return (
                <option key={tier.code || tier.name} value={optionValue}>
                  {tier.name}
                  {limitLabel}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className={labelClass} htmlFor="member-department">
            Department / Cohort
          </label>
          <input
            id="member-department"
            name="department"
            placeholder="e.g. Computer Science"
            value={form.department}
            onChange={handleChange}
            className={inputClass}
          />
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
          disabled={submitting}
          className="h-9 px-5 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
        >
          {submitting
            ? "Saving..."
            : member
            ? "Update Member"
            : "Save Member"}
        </button>
      </div>
    </form>
  );
}

export default MemberForm;
