import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { TbSearch, TbPlus } from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";

import MemberTable from "../components/members/MemberTable";
import MemberModal from "../components/members/MemberModal";
import MemberForm from "../components/members/MemberForm";

import { getMembers, deleteMember } from "../services/memberService";

function Members() {
  const [members, setMembers] = useState([]);
  const [open, setOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [search, setSearch] = useState("");

  const loadMembers = async () => {
    try {
      const res = await getMembers();
      setMembers(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchMembers = async () => {
      try {
        const res = await getMembers();
        if (!ignore) {
          setMembers(res.data);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchMembers();

    return () => {
      ignore = true;
    };
  }, []);

  const handleDelete = async (member) => {
    const result = await Swal.fire({
      title: "Delete Member?",
      text: `Delete "${member.full_name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#DC2626",
      cancelButtonColor: "#475569",
      confirmButtonText: "Delete",
    });

    if (!result.isConfirmed) return;

    try {
      await deleteMember(member.id);

      Swal.fire({
        icon: "success",
        title: "Deleted",
        text: "Member deleted successfully.",
        timer: 1500,
        showConfirmButton: false,
      });

      loadMembers();
    } catch (err) {
      console.error(err);

      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Unable to delete member.",
      });
    }
  };

  const filteredMembers = members.filter((member) => {
    const keyword = search.toLowerCase();

    return (
      (member.full_name || "").toLowerCase().includes(keyword) ||
      (member.email || "").toLowerCase().includes(keyword) ||
      (member.phone || "").toLowerCase().includes(keyword) ||
      (member.membership_type || "").toLowerCase().includes(keyword)
    );
  });

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Member Registry
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Patron directory, membership classifications, and enrollment records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <TbSearch
              size={16}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="text"
              placeholder="Name, email, phone, tier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedMember(null);
              setOpen(true);
            }}
            className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <TbPlus size={16} strokeWidth={1.6} />
            <span>Add Member</span>
          </button>
        </div>
      </div>

      <MemberTable
        members={filteredMembers}
        onEdit={(member) => {
          setSelectedMember(member);
          setOpen(true);
        }}
        onDelete={handleDelete}
      />

      <MemberModal
        open={open}
        title={selectedMember ? "Edit Member" : "Add New Member"}
        onClose={() => setOpen(false)}
      >
        <MemberForm
          member={selectedMember}
          onSuccess={() => {
            setOpen(false);
            loadMembers();
          }}
        />
      </MemberModal>
    </MainLayout>
  );
}

export default Members;
