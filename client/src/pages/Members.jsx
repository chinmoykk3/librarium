import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Swal from "sweetalert2";
import { TbSearch, TbPlus, TbUpload, TbBarcode } from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import MemberTable from "../components/members/MemberTable";
import MemberModal from "../components/members/MemberModal";
import MemberForm from "../components/members/MemberForm";
import MemberCardModal from "../components/members/MemberCardModal";

import { extractErrorMessage } from "../api/axios";
import {
  getMembers,
  getV1Members,
  deleteMember,
  blockMember,
  unblockMember,
  bulkImportMembers,
  downloadMemberClearancePdf,
} from "../services/memberService";

const SAMPLE_MEMBER_CSV = `full_name,email,phone,membership_type,department
Aarav Sharma,aarav.sharma@librarium.edu,+91 98111 22334,Student,Computer Science
Dr. Meera Iyer,meera.iyer@librarium.edu,+91 98222 33445,Faculty,Physics`;

function Members() {
  const [members, setMembers] = useState([]);
  const [open, setOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [cardModalMember, setCardModalMember] = useState(null);
  const [search, setSearch] = useState("");

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState(SAMPLE_MEMBER_CSV);
  const [importReport, setImportReport] = useState(null);
  const [importing, setImporting] = useState(false);

  const loadMembers = async () => {
    try {
      const rows = await getV1Members();
      setMembers(Array.isArray(rows) ? rows : rows?.items ?? []);
    } catch {
      try {
        const res = await getMembers();
        const rows = res.data?.data ?? res.data ?? [];
        setMembers(Array.isArray(rows) ? rows : []);
      } catch (err) {
        console.error(err);
      }
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchMembers = async () => {
      try {
        let rows = [];
        try {
          const data = await getV1Members();
          rows = Array.isArray(data) ? data : data?.items ?? [];
        } catch {
          const res = await getMembers();
          const legacy = res.data?.data ?? res.data ?? [];
          rows = Array.isArray(legacy) ? legacy : [];
        }

        if (!ignore) {
          setMembers(rows);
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
        title: "Cannot Delete Member",
        text: extractErrorMessage(err, "Unable to delete member."),
      });
    }
  };

  const handleToggleBlock = async (member) => {
    const isSuspended =
      String(member.status || "ACTIVE").toUpperCase() === "SUSPENDED";

    if (isSuspended) {
      const confirm = await Swal.fire({
        title: "Reinstate Member?",
        text: `Restore active borrowing privileges for "${member.full_name}"?`,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Reinstate",
        confirmButtonColor: "#1D4ED8",
        cancelButtonColor: "#475569",
      });
      if (!confirm.isConfirmed) return;

      try {
        await unblockMember(member.id);
        toast.success("Member reinstated");
        loadMembers();
      } catch (err) {
        toast.error(extractErrorMessage(err, "Unable to reinstate member"));
      }
      return;
    }

    const result = await Swal.fire({
      title: "Suspend Borrowing Privileges",
      text: `Suspend "${member.full_name}" from borrowing?`,
      input: "text",
      inputLabel: "Suspension Reason",
      inputPlaceholder: "e.g. Overdue items or unpaid fine threshold",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Suspend Member",
      confirmButtonColor: "#DC2626",
      cancelButtonColor: "#475569",
    });

    if (!result.isConfirmed) return;

    try {
      await blockMember(member.id, result.value || "Administrative block");
      toast.success("Member suspended");
      loadMembers();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to suspend member"));
    }
  };

  const handleOpenCardModal = (member) => {
    setCardModalMember(member);
  };

  const handleDownloadClearance = async (member) => {
    try {
      await downloadMemberClearancePdf(member.id, member.member_code);
    } catch (err) {
      Swal.fire({
        icon: "warning",
        title: "Clearance Certificate Blocked",
        text: extractErrorMessage(
          err,
          "Member has active loans or unpaid fines preventing No-Dues clearance."
        ),
      });
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setImportReport(null);
  };

  const runBulkImport = async (dryRun) => {
    const raw = importText.trim();
    if (!raw) {
      toast.error("Paste CSV or JSON patron rows first");
      return;
    }

    try {
      setImporting(true);
      let payload = { dryRun };
      if (raw.startsWith("[") || raw.startsWith("{")) {
        const parsed = JSON.parse(raw);
        payload.rows = Array.isArray(parsed) ? parsed : parsed.rows || [];
      } else {
        payload.csv = raw;
      }

      const report = await bulkImportMembers(payload);
      setImportReport(report);

      if (!dryRun) {
        toast.success(
          `Imported ${report?.imported ?? report?.created ?? 0} patron records`
        );
        loadMembers();
      } else {
        toast.info("Dry-run validation completed");
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Bulk patron import failed"));
    } finally {
      setImporting(false);
    }
  };

  const filteredMembers = members.filter((member) => {
    const keyword = search.toLowerCase();

    return (
      (member.full_name || "").toLowerCase().includes(keyword) ||
      (member.member_code || "").toLowerCase().includes(keyword) ||
      (member.email || "").toLowerCase().includes(keyword) ||
      (member.phone || "").toLowerCase().includes(keyword) ||
      (member.membership_type || member.tier_name || "")
        .toLowerCase()
        .includes(keyword)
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
            Patron directory, membership tiers, suspensions, ID cards, and No-Dues clearance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <TbSearch
              size={16}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="text"
              placeholder="Name, code, email, tier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <Link
            to="/id-cards"
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <TbBarcode size={16} strokeWidth={1.6} />
            <span>ID Card Scanner</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setImportReport(null);
              setImportOpen(true);
            }}
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <TbUpload size={16} strokeWidth={1.6} />
            <span>Bulk Import</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedMember(null);
              setOpen(true);
            }}
            className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
        onDownloadCard={handleOpenCardModal}
        onDownloadClearance={handleDownloadClearance}
        onToggleBlock={handleToggleBlock}
      />

      <MemberCardModal
        open={Boolean(cardModalMember)}
        member={cardModalMember}
        onClose={() => setCardModalMember(null)}
        onUpdated={loadMembers}
      />

      <MemberModal
        open={open}
        title={selectedMember ? "Edit Member" : "Add New Member"}
        onClose={() => setOpen(false)}
      >
        <MemberForm
          key={selectedMember?.id ?? "new"}
          member={selectedMember}
          onSuccess={() => {
            setOpen(false);
            loadMembers();
          }}
        />
      </MemberModal>

      <MemberModal
        open={importOpen}
        title="Bulk Patron Cohort Import (CSV / JSON)"
        onClose={() => setImportOpen(false)}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="bulk-member-file"
              className="text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Upload `.csv` / `.json` or paste rows below
            </label>
            <input
              id="bulk-member-file"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={handleImportFile}
              className="text-[12px] text-[var(--text-secondary)] file:mr-2 file:h-8 file:px-2.5 file:rounded-[4px] file:border file:border-[var(--border-strong)] file:bg-[var(--bg-elevated)] file:text-[12px] file:text-[var(--text-primary)] cursor-pointer"
            />
          </div>

          <textarea
            rows={7}
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportReport(null);
            }}
            placeholder="Paste CSV with header or JSON array..."
            className="w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] p-3 font-mono text-[12px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
          />

          {importReport && (
            <div className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 space-y-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-[var(--text-primary)]">
                  Total: {importReport.total ?? 0}
                </span>
                <span className="text-[#15803D] dark:text-[#34D399]">
                  Valid/Imported: {importReport.imported ?? importReport.valid ?? 0}
                </span>
                <span className="text-[#B45309] dark:text-[#FBBF24]">
                  Skipped/Errors: {(importReport.errors || []).length}
                </span>
              </div>
              {Array.isArray(importReport.errors) &&
                importReport.errors.length > 0 && (
                  <ul className="max-h-28 overflow-y-auto space-y-1 font-mono text-[11px] text-[#B91C1C] dark:text-[#F87171]">
                    {importReport.errors.map((errItem, idx) => (
                      <li key={idx}>
                        Row {errItem.row ?? idx + 1}:{" "}
                        {errItem.reason || errItem.message || JSON.stringify(errItem)}
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          )}

          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={() => runBulkImport(true)}
              className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {importing ? "Validating..." : "Dry-Run Validate"}
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => runBulkImport(false)}
              className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {importing ? "Importing..." : "Commit Import"}
            </button>
          </div>
        </div>
      </MemberModal>
    </MainLayout>
  );
}

export default Members;
