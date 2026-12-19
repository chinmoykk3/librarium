import { useEffect, useState } from "react";
import Select from "react-select";
import Swal from "sweetalert2";
import {
  TbIdBadge2,
  TbBarcode,
  TbCheck,
  TbAlertSquare,
  TbDownload,
  TbBan,
  TbArrowsExchange,
  TbSearch,
  TbRefresh,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import BarcodeScannerPanel from "../components/common/BarcodeScannerPanel";
import BarcodeSvg from "../components/common/BarcodeSvg";
import MemberCardModal from "../components/members/MemberCardModal";
import { extractErrorMessage } from "../api/axios";
import {
  getV1Members,
  getMembers,
  listAllMemberCards,
  scanMemberCard,
  issueMemberCard,
  revokeMemberCard,
  downloadMemberCardPdf,
  downloadBatchCardsPdf,
} from "../services/memberService";
import { issueBookV1, returnBookV1 } from "../services/borrowService";

const selectStyles = {
  control: (base, state) => ({
    ...base,
    backgroundColor: "var(--bg-elevated)",
    borderColor: state.isFocused ? "#2563EB" : "var(--border-strong)",
    boxShadow: state.isFocused ? "0 0 0 1px #2563EB" : "none",
    borderRadius: "4px",
    minHeight: "36px",
    fontSize: "13px",
    color: "var(--text-primary)",
  }),
  menu: (base) => ({
    ...base,
    backgroundColor: "var(--bg-surface)",
    border: "1px solid var(--border-strong)",
    borderRadius: "4px",
    zIndex: 60,
  }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected
      ? "#2563EB"
      : state.isFocused
      ? "var(--bg-subtle)"
      : "transparent",
    color: state.isSelected ? "#FFFFFF" : "var(--text-primary)",
    fontSize: "13px",
    cursor: "pointer",
  }),
  singleValue: (base) => ({ ...base, color: "var(--text-primary)" }),
  input: (base) => ({ ...base, color: "var(--text-primary)" }),
  placeholder: (base) => ({ ...base, color: "var(--text-muted)" }),
};

function CardStatusTag({ status }) {
  const normalized = String(status || "ACTIVE").toUpperCase();
  if (normalized === "ACTIVE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-2 py-0.5 text-[11px] font-medium text-[#15803D] dark:text-[#34D399]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        ACTIVE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-2 py-0.5 text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
      {normalized}
    </span>
  );
}

function IdCards() {
  const [activeTab, setActiveTab] = useState("scanner");

  // Scanner desk state
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [copyBarcode, setCopyBarcode] = useState("");
  const [issuingBook, setIssuingBook] = useState(false);
  const [returningId, setReturningId] = useState(null);

  // Registry state
  const [cards, setCards] = useState([]);
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [issuingCard, setIssuingCard] = useState(false);

  // Card modal state
  const [modalMember, setModalMember] = useState(null);

  const loadRegistry = async (qVal = search, statusVal = statusFilter) => {
    try {
      const data = await listAllMemberCards({
        q: qVal.trim() || undefined,
        status: statusVal || undefined,
        limit: 100,
      });
      setCards(Array.isArray(data) ? data : data?.items ?? []);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to load ID cards registry"));
    }
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const [cardsRes, membersRes] = await Promise.all([
          listAllMemberCards({ limit: 100 }).catch(() => []),
          getV1Members({ limit: 100 }).catch(async () => {
            const legacy = await getMembers();
            return legacy.data?.data ?? legacy.data ?? [];
          }),
        ]);
        if (!active) return;
        setCards(Array.isArray(cardsRes) ? cardsRes : cardsRes?.items ?? []);
        const memberRows = Array.isArray(membersRes)
          ? membersRes
          : membersRes?.items ?? [];
        setMembers(memberRows);
      } catch (err) {
        console.error(err);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  const handleScanCode = async (rawCode) => {
    const code = String(rawCode || "").trim();
    if (!code) return;
    try {
      setScanning(true);
      const data = await scanMemberCard(code);
      setScanResult(data);
      if (data?.warnings?.some((w) => w.severity === "danger")) {
        toast.warning("Card alert detected — check verification warnings");
      } else {
        toast.success(`Verified ${data?.member?.full_name || code}`);
      }
    } catch (err) {
      setScanResult(null);
      toast.error(extractErrorMessage(err, "ID card or patron not found"));
    } finally {
      setScanning(false);
    }
  };

  const refreshScannedPatron = async () => {
    if (!scanResult?.scanned_code) return;
    try {
      const updated = await scanMemberCard(scanResult.scanned_code);
      setScanResult(updated);
    } catch {
      // Keep current state if refresh fails
    }
  };

  const handleDeskQuickIssue = async (e) => {
    e.preventDefault();
    const barcodeVal = copyBarcode.trim();
    if (!scanResult?.member?.id || !barcodeVal) {
      toast.error("Scan or enter a book copy barcode");
      return;
    }

    try {
      setIssuingBook(true);
      await issueBookV1({
        member_id: scanResult.member.id,
        card_barcode: scanResult.card?.barcode_value || undefined,
        copy_barcode: barcodeVal,
      });
      toast.success(`Issued copy ${barcodeVal} to ${scanResult.member.full_name}`);
      setCopyBarcode("");
      await refreshScannedPatron();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to issue book"));
    } finally {
      setIssuingBook(false);
    }
  };

  const handleDeskReturn = async (borrowing) => {
    try {
      setReturningId(borrowing.id);
      await returnBookV1(borrowing.id, { condition_grade: "GOOD" });
      toast.success(`Returned "${borrowing.title}"`);
      await refreshScannedPatron();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to return book"));
    } finally {
      setReturningId(null);
    }
  };

  const handleQuickIssueNewCard = async () => {
    if (!selectedMemberId) {
      toast.error("Select a patron to issue an ID card");
      return;
    }

    try {
      setIssuingCard(true);
      const res = await issueMemberCard(selectedMemberId, {
        issue_reason: "NEW_ENROLLMENT",
      });
      toast.success(`Issued card ${res?.card?.card_number || ""}`);
      setSelectedMemberId("");
      await loadRegistry();
      if (res?.member) {
        setModalMember(res.member);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to issue identity card"));
    } finally {
      setIssuingCard(false);
    }
  };

  const handleRevokeCard = async (card) => {
    const confirm = await Swal.fire({
      title: `Revoke ${card.card_number}?`,
      text: `Mark ${card.full_name}'s identity card as LOST/REVOKED?`,
      input: "select",
      inputOptions: {
        LOST: "Lost",
        DAMAGED: "Damaged",
        REVOKED: "Revoked",
      },
      inputValue: "LOST",
      showCancelButton: true,
      confirmButtonText: "Revoke Card",
      confirmButtonColor: "#DC2626",
      cancelButtonColor: "#475569",
    });

    if (!confirm.isConfirmed) return;

    try {
      await revokeMemberCard(card.id, {
        status: confirm.value || "REVOKED",
        reason: `Marked ${confirm.value || "REVOKED"} from registry`,
      });
      toast.success("Card revoked");
      await loadRegistry();
      if (scanResult?.card?.id === card.id) {
        await refreshScannedPatron();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to revoke card"));
    }
  };

  const memberOptions = members.map((m) => ({
    value: m.id,
    label: [m.member_code ? `[${m.member_code}]` : null, m.full_name, m.email ? `(${m.email})` : null]
      .filter(Boolean)
      .join(" "),
  }));

  const hasDangerWarning = Boolean(
    scanResult?.warnings?.some((w) => w.severity === "danger")
  );

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Identity Cards &amp; Barcode Scanner
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Issue scannable Code-128 patron ID cards, verify cards at the desk, and manage card lifecycle
          </p>
        </div>

        <div className="inline-flex rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab("scanner")}
            className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === "scanner"
                ? "bg-[#1D4ED8] dark:bg-[#2563EB] text-white"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <TbBarcode size={15} strokeWidth={1.6} />
            <span>Desk Scanner</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("registry");
              loadRegistry();
            }}
            className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === "registry"
                ? "bg-[#1D4ED8] dark:bg-[#2563EB] text-white"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <TbIdBadge2 size={15} strokeWidth={1.6} />
            <span>Issued Cards Registry</span>
          </button>
        </div>
      </div>

      {activeTab === "scanner" ? (
        <div className="space-y-6">
          {/* Scanner Bar */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5">
            <BarcodeScannerPanel onScan={handleScanCode} loading={scanning} />
          </div>

          {!scanResult ? (
            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-10 text-center">
              <TbIdBadge2
                size={32}
                strokeWidth={1.5}
                className="mx-auto text-[var(--text-muted)] mb-2.5"
              />
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Ready for ID Card Barcode Scan
              </p>
              <p className="text-[12px] text-[var(--text-secondary)] mt-1 max-w-lg mx-auto">
                Scan a patron&apos;s Code-128 ID card with a USB barcode scanner, use the live camera scanner, or enter a card barcode / member code above to verify privileges and circulate books.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Verification Banner */}
              <div
                className={`rounded-[6px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                  hasDangerWarning
                    ? "border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 text-[#B91C1C] dark:text-[#F87171]"
                    : scanResult.can_borrow
                    ? "border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 text-[#15803D] dark:text-[#34D399]"
                    : "border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 text-[#B45309] dark:text-[#FBBF24]"
                }`}
              >
                <div className="flex items-center gap-2.5 text-[13px] font-medium">
                  {hasDangerWarning || !scanResult.can_borrow ? (
                    <TbAlertSquare size={18} strokeWidth={1.6} />
                  ) : (
                    <TbCheck size={18} strokeWidth={1.6} />
                  )}
                  <span>
                    {hasDangerWarning
                      ? "CIRCULATION BLOCKED — Card or patron account requires review"
                      : scanResult.can_borrow
                      ? "VERIFIED PATRON — Active identity card cleared for circulation"
                      : "BORROWING HOLD — Patron quota or account warning active"}
                  </span>
                </div>

                <span className="font-mono text-[12px] tabular-nums">
                  Matched via {scanResult.match_type === "card" ? "Card Barcode" : "Member Code"}:{" "}
                  {scanResult.scanned_code}
                </span>
              </div>

              {/* Warnings list if any */}
              {Array.isArray(scanResult.warnings) &&
                scanResult.warnings.length > 0 && (
                  <div className="space-y-2">
                    {scanResult.warnings.map((w, idx) => (
                      <div
                        key={`${w.code}-${idx}`}
                        className={`rounded-[4px] border px-3.5 py-2 text-[12px] flex items-center gap-2 ${
                          w.severity === "danger"
                            ? "border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/30 text-[#B91C1C] dark:text-[#F87171]"
                            : "border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/30 text-[#B45309] dark:text-[#FBBF24]"
                        }`}
                      >
                        <TbAlertSquare size={15} strokeWidth={1.6} className="shrink-0" />
                        <span>{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}

              {/* Patron Card + Desk Quick Checkout */}
              <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-6">
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                        {scanResult.member.full_name}
                      </h2>
                      <p className="font-mono text-[12px] text-[var(--text-secondary)] mt-0.5">
                        {scanResult.member.member_code} ·{" "}
                        {scanResult.member.email}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {scanResult.card ? (
                        <CardStatusTag status={scanResult.card.status} />
                      ) : (
                        <span className="rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-2 py-0.5 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
                          NO CARD ISSUED
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-hairline)]">
                    <div>
                      <span className="block text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        Tier
                      </span>
                      <span className="text-[13px] font-medium text-[var(--text-primary)]">
                        {scanResult.member.tier_name ||
                          scanResult.member.membership_type ||
                          "Standard"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        Active Loans
                      </span>
                      <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
                        {scanResult.obligations.active_loans} /{" "}
                        {scanResult.obligations.max_active_loans}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        Unpaid Fines
                      </span>
                      <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
                        ₹
                        {(
                          Number(scanResult.obligations.unpaid_paise || 0) / 100
                        ).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        Card Number
                      </span>
                      <span className="font-mono text-[12px] text-[var(--text-primary)]">
                        {scanResult.card?.card_number || "—"}
                      </span>
                    </div>
                  </div>

                  {scanResult.card?.barcode_value && (
                    <BarcodeSvg value={scanResult.card.barcode_value} />
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setModalMember(scanResult.member)}
                      className="h-9 px-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <TbIdBadge2 size={15} strokeWidth={1.6} />
                      <span>
                        {scanResult.card
                          ? "Manage / Reissue Card"
                          : "Issue ID Card"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadMemberCardPdf(
                          scanResult.member.id,
                          scanResult.card?.card_number ||
                            scanResult.member.member_code,
                          scanResult.card?.id || null
                        )
                      }
                      className="h-9 px-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <TbDownload size={15} strokeWidth={1.6} />
                      <span>Download PDF</span>
                    </button>
                  </div>
                </div>

                {/* Quick Book Checkout Using Scanned ID Card */}
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 pb-3 mb-4 border-b border-[var(--border-hairline)]">
                      <TbArrowsExchange
                        size={18}
                        strokeWidth={1.6}
                        className="text-[#1D4ED8] dark:text-[#60A5FA]"
                      />
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                          Quick Desk Checkout
                        </h3>
                        <p className="text-[12px] text-[var(--text-secondary)]">
                          Scan a book copy barcode to issue directly to{" "}
                          {scanResult.member.full_name}
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleDeskQuickIssue} className="space-y-3">
                      <div>
                        <label
                          htmlFor="desk-copy-barcode"
                          className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                        >
                          Book Copy Barcode
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <TbBarcode
                              size={16}
                              strokeWidth={1.6}
                              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                            />
                            <input
                              id="desk-copy-barcode"
                              type="text"
                              value={copyBarcode}
                              onChange={(e) => setCopyBarcode(e.target.value)}
                              placeholder="Scan book barcode (e.g. ACC-1-1)"
                              className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={
                              issuingBook ||
                              !copyBarcode.trim() ||
                              !scanResult.can_borrow
                            }
                            className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            {issuingBook ? "Issuing..." : "Issue Book"}
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] text-[12px] text-[var(--text-muted)] font-mono">
                    Loan Window: {scanResult.obligations.loan_days} days ·
                    Active Loans: {scanResult.obligations.active_loans}/
                    {scanResult.obligations.max_active_loans}
                  </div>
                </div>
              </div>

              {/* Active Borrowings on Scanned Card */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Current Active Loans ({scanResult.active_borrowings.length})
                  </h3>
                </div>

                <table className="w-full text-left border-collapse">
                  <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                    <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                      <th className="px-4 py-2">Book Title</th>
                      <th className="px-4 py-2">Copy Barcode</th>
                      <th className="px-4 py-2">Due Date</th>
                      <th className="px-4 py-2">Schedule</th>
                      <th className="px-4 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scanResult.active_borrowings.length === 0 ? (
                      <tr>
                        <td
                          colSpan="5"
                          className="py-8 text-center text-[13px] text-[var(--text-muted)]"
                        >
                          Patron has zero active loans.
                        </td>
                      </tr>
                    ) : (
                      scanResult.active_borrowings.map((item) => {
                        const overdueDays = Number(item.overdue_days || 0);
                        return (
                          <tr
                            key={item.id}
                            className="border-b border-[var(--border-hairline)] last:border-b-0 text-[13px]"
                          >
                            <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                              {item.title}
                            </td>
                            <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">
                              {item.copy_barcode || "—"}
                            </td>
                            <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                              {item.due_date
                                ? String(item.due_date).slice(0, 10)
                                : "—"}
                            </td>
                            <td className="px-4 py-3">
                              {overdueDays > 0 ? (
                                <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-2 py-0.5 font-mono text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171]">
                                  {overdueDays}d Overdue
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-2 py-0.5 text-[11px] font-medium text-[#15803D] dark:text-[#34D399]">
                                  On Time
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                disabled={returningId === item.id}
                                onClick={() => handleDeskReturn(item)}
                                className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                              >
                                {returningId === item.id
                                  ? "Returning..."
                                  : "Return Copy"}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Quick Issue Bar */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex-1 min-w-[260px]">
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                Issue Identity Card to Patron
              </label>
              <Select
                options={memberOptions}
                value={
                  memberOptions.find((opt) => opt.value === selectedMemberId) ||
                  null
                }
                onChange={(opt) => setSelectedMemberId(opt ? opt.value : "")}
                placeholder="Search patron by name, code, or email..."
                isClearable
                styles={selectStyles}
              />
            </div>

            <button
              type="button"
              disabled={issuingCard || !selectedMemberId}
              onClick={handleQuickIssueNewCard}
              className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <TbIdBadge2 size={16} strokeWidth={1.6} />
              <span>{issuingCard ? "Issuing..." : "Issue ID Card"}</span>
            </button>
          </div>

          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <TbSearch
                size={16}
                strokeWidth={1.6}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") loadRegistry(e.target.value, statusFilter);
                }}
                placeholder="Filter by card #, barcode, or patron..."
                className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                loadRegistry(search, e.target.value);
              }}
              className="h-9 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="LOST">LOST</option>
              <option value="DAMAGED">DAMAGED</option>
              <option value="REVOKED">REVOKED</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>

            <button
              type="button"
              onClick={() => loadRegistry(search, statusFilter)}
              className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <TbRefresh size={15} strokeWidth={1.6} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadBatchCardsPdf({
                  card_ids: cards
                    .filter((c) => c.status === "ACTIVE")
                    .map((c) => c.id),
                }).catch((err) =>
                  toast.error(extractErrorMessage(err, "Unable to export batch ID sheet"))
                )
              }
              className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <TbDownload size={15} strokeWidth={1.6} />
              <span>Batch ID Sheet PDF</span>
            </button>
          </div>

          {/* Registry Table */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">Card Number</th>
                  <th className="px-4 py-2.5">Barcode</th>
                  <th className="px-4 py-2.5">Patron</th>
                  <th className="px-4 py-2.5">Issued</th>
                  <th className="px-4 py-2.5">Expires</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {cards.length === 0 ? (
                  <tr>
                    <td
                      colSpan="7"
                      className="py-12 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No identity cards issued yet. Select a patron above to issue their first card.
                    </td>
                  </tr>
                ) : (
                  cards.map((card) => (
                    <tr
                      key={card.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors text-[13px]"
                    >
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                        {card.card_number}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">
                        {card.barcode_value}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">
                          {card.full_name}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">
                          {card.member_code} · {card.tier_name || "Standard"}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {card.issued_at
                          ? String(card.issued_at).slice(0, 10)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {card.expires_at
                          ? String(card.expires_at).slice(0, 10)
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <CardStatusTag status={card.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("scanner");
                              handleScanCode(card.barcode_value);
                            }}
                            className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            title="Test Scan in Desk Scanner"
                          >
                            <TbBarcode size={15} strokeWidth={1.6} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setModalMember({
                                id: card.member_id,
                                full_name: card.full_name,
                                member_code: card.member_code,
                                tier_name: card.tier_name,
                              })
                            }
                            className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            title="View / Reissue Card"
                          >
                            <TbIdBadge2 size={15} strokeWidth={1.6} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              downloadMemberCardPdf(
                                card.member_id,
                                card.card_number,
                                card.id
                              )
                            }
                            className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            title="Download PDF Card"
                          >
                            <TbDownload size={15} strokeWidth={1.6} />
                          </button>

                          {card.status === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => handleRevokeCard(card)}
                              className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 cursor-pointer"
                              title="Revoke Card"
                            >
                              <TbBan size={15} strokeWidth={1.6} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <MemberCardModal
        open={Boolean(modalMember)}
        member={modalMember}
        onClose={() => setModalMember(null)}
        onUpdated={() => {
          loadRegistry();
          refreshScannedPatron();
        }}
      />
    </MainLayout>
  );
}

export default IdCards;
