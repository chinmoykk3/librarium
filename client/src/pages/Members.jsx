import { useEffect, useState } from "react";
import MainLayout from "../layouts/MainLayout";

import MemberTable from "../components/members/MemberTable";
import MemberModal from "../components/members/MemberModal";
import MemberForm from "../components/members/MemberForm";

import Swal from "sweetalert2";

import { getMembers, deleteMember } from "../services/memberService";

function Members() {
  const [members, setMembers] = useState([]);
  const [open, setOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    loadMembers();
  }, []);

  const loadMembers = async () => {
    try {
      const res = await getMembers();
      setMembers(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (member) => {
    const result = await Swal.fire({
      title: "Delete Member?",
      text: `Delete "${member.full_name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Delete",
    });

    if (!result.isConfirmed) return;

    try {
      await deleteMember(member.id);

      Swal.fire({
        icon: "success",
        title: "Deleted!",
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
      member.full_name.toLowerCase().includes(keyword) ||
      member.email.toLowerCase().includes(keyword) ||
      member.phone.toLowerCase().includes(keyword) ||
      (member.membership_type || "").toLowerCase().includes(keyword)
    );
  });

  return (
    <MainLayout>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-4xl font-bold text-white">Members</h1>

        <div className="flex gap-4">
          <input
            type="text"
            placeholder="🔍 Search Members..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-[#1F2937] text-white px-4 py-3 rounded-xl w-72 border border-gray-700 outline-none focus:border-cyan-500"
          />

          <button
            onClick={() => {
              setSelectedMember(null);
              setOpen(true);
            }}
            className="bg-cyan-600 hover:bg-cyan-700 px-5 py-3 rounded-xl text-white"
          >
            + Add Member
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
