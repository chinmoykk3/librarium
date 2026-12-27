import { useEffect, useState } from "react";
import Select from "react-select";
import Swal from "sweetalert2";
import {
  TbPlus,
  TbArrowsExchange,
  TbClockHour4,
  TbX,
  TbBellRinging,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import BorrowTable from "../components/borrowings/BorrowTable";
import BorrowModal from "../components/borrowings/BorrowModal";
import BorrowForm from "../components/borrowings/BorrowForm";

import { extractErrorMessage } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { getStoredUser, isAdminUser } from "../utils/roles";
import {
  getBorrowings,
  getV1Borrowings,
  returnBookV1,
  renewBorrowing,
  markBorrowingLost,
  triggerOverdueReminders,
  getReservations,
  createReservation,
  cancelReservation,
  getBooks,
  getMembers,
} from "../services/borrowService";
import { getMyMemberProfile } from "../services/memberService";

const CONDITION_OPTIONS = [
  { value: "GOOD", label: "GOOD — Standard serviceable condition" },
  { value: "NEW", label: "NEW — Unmarked / like new" },
  { value: "FAIR", label: "FAIR — Minor shelf wear" },
  { value: "DAMAGED", label: "DAMAGED — Requires repair / maintenance" },
  { value: "LOST", label: "LOST — Item unreturned / lost" },
];

const holdSelectStyles = {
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

function ReservationStatusTag({ status }) {
  const normalized = String(status || "QUEUED").toUpperCase();
  if (normalized === "READY" || normalized === "FULFILLED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-2 py-0.5 text-[11px] font-medium text-[#15803D] dark:text-[#34D399]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        {normalized}
      </span>
    );
  }
  if (normalized === "QUEUED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-2 py-0.5 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
        QUEUED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[var(--text-muted)]" />
      {normalized}
    </span>
  );
}

function Borrowings() {
  const auth = useAuth();
  const isAdmin = isAdminUser(getStoredUser(auth?.user));
  const [activeTab, setActiveTab] = useState("ledger");
  const [borrowings, setBorrowings] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [allBooks, setAllBooks] = useState([]);
  const [allMembers, setAllMembers] = useState([]);

  const [issueOpen, setIssueOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnCondition, setReturnCondition] = useState("GOOD");
  const [returning, setReturning] = useState(false);

  const [holdOpen, setHoldOpen] = useState(false);
  const [holdForm, setHoldForm] = useState({ member_id: "", book_id: "" });
  const [placingHold, setPlacingHold] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);

  const loadBorrowings = async () => {
    try {
      const res = await getV1Borrowings();
      setBorrowings(Array.isArray(res.items) ? res.items : []);
    } catch {
      try {
        const legacy = await getBorrowings();
        const rows = legacy.data?.data ?? legacy.data ?? [];
        setBorrowings(Array.isArray(rows) ? rows : []);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const loadReservations = async () => {
    try {
      const rows = await getReservations();
      setReservations(Array.isArray(rows) ? rows : []);
    } catch {
      setReservations([]);
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchInitial = async () => {
      try {
        let borrowRows = [];
        try {
          const v1Res = await getV1Borrowings();
          borrowRows = Array.isArray(v1Res.items) ? v1Res.items : [];
        } catch {
          const legacyRes = await getBorrowings();
          const raw = legacyRes.data?.data ?? legacyRes.data ?? [];
          borrowRows = Array.isArray(raw) ? raw : [];
        }

        const [resRows, booksRes, membersRes] = await Promise.all([
          getReservations().catch(() => []),
          getBooks().catch(() => ({ data: [] })),
          isAdmin
            ? getMembers().catch(() => ({ data: [] }))
            : getMyMemberProfile()
                .then((me) => ({ data: me ? [me] : [] }))
                .catch(() => ({ data: [] })),
        ]);

        if (!ignore) {
          setBorrowings(borrowRows);
          setReservations(Array.isArray(resRows) ? resRows : []);
          const bRows = booksRes.data?.data ?? booksRes.data ?? [];
          const mRows = membersRes.data?.data ?? membersRes.data ?? [];
          const memberList = Array.isArray(mRows) ? mRows : [];
          setAllBooks(Array.isArray(bRows) ? bRows : []);
          setAllMembers(memberList);
          if (!isAdmin && memberList[0]?.id) {
            setHoldForm((prev) => ({
              ...prev,
              member_id: prev.member_id || memberList[0].id,
            }));
          }
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchInitial();
    return () => {
      ignore = true;
    };
  }, [isAdmin]);

  const handleOpenReturn = (borrowOrId) => {
    const target =
      typeof borrowOrId === "object"
        ? borrowOrId
        : borrowings.find((b) => b.id === borrowOrId) || { id: borrowOrId };
    setReturnCondition("GOOD");
    setReturnTarget(target);
  };

  const handleConfirmReturn = async (e) => {
    e.preventDefault();
    if (!returnTarget) return;

    try {
      setReturning(true);
      const result = await returnBookV1(returnTarget.id, {
        condition_grade: returnCondition,
      });

      const fineNote =
        result?.assessed_fines?.length > 0 || result?.fine > 0
          ? " Fine assessment recorded on ledger."
          : "";
      const holdNote = result?.next_hold
        ? " Next queued hold promoted to READY."
        : "";

      setReturnTarget(null);
      await Swal.fire({
        icon: "success",
        title: "Book Returned",
        text: `Check-in recorded (${returnCondition}).${fineNote}${holdNote}`,
        timer: 2000,
        showConfirmButton: false,
      });

      await Promise.all([loadBorrowings(), loadReservations()]);
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "Unable to Return Book",
        text: extractErrorMessage(err, "Return transaction failed."),
      });
    } finally {
      setReturning(false);
    }
  };

  const handleRenew = async (borrow) => {
    const confirm = await Swal.fire({
      title: "Renew Circulation Loan?",
      text: `Extend due date for "${borrow.title}" (${borrow.full_name})?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Renew Loan",
      confirmButtonColor: "#1D4ED8",
      cancelButtonColor: "#475569",
    });

    if (!confirm.isConfirmed) return;

    try {
      const updated = await renewBorrowing(borrow.id);
      const nextDue = updated?.due_date
        ? String(updated.due_date).split("T")[0]
        : null;

      await Swal.fire({
        icon: "success",
        title: "Loan Renewed",
        text: nextDue ? `New due date: ${nextDue}` : "Due date extended.",
        timer: 1600,
        showConfirmButton: false,
      });

      loadBorrowings();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Renewal Blocked",
        text: extractErrorMessage(
          err,
          "Loan cannot be renewed (max renewals or active hold)."
        ),
      });
    }
  };

  const handleMarkLost = async (borrow) => {
    const confirm = await Swal.fire({
      title: "Mark Item as Lost?",
      text: `Mark "${borrow.title}" (${borrow.full_name}) as LOST and assess replacement fine?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Mark Lost & Assess Fine",
      confirmButtonColor: "#DC2626",
      cancelButtonColor: "#475569",
    });

    if (!confirm.isConfirmed) return;

    try {
      await markBorrowingLost(borrow.id);
      await Swal.fire({
        icon: "success",
        title: "Marked Lost",
        text: "Copy marked LOST and replacement fine assessed on ledger.",
        timer: 1800,
        showConfirmButton: false,
      });
      loadBorrowings();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Operation Failed",
        text: extractErrorMessage(err, "Unable to mark loan as lost."),
      });
    }
  };

  const handlePlaceHold = async (e) => {
    e.preventDefault();
    const targetMemberId = holdForm.member_id || (!isAdmin ? allMembers[0]?.id : "");
    if ((!targetMemberId && isAdmin) || !holdForm.book_id) {
      toast.error(isAdmin ? "Select both a member and a book title" : "Select a book title");
      return;
    }

    try {
      setPlacingHold(true);
      await createReservation({
        book_id: holdForm.book_id,
        ...(targetMemberId ? { member_id: targetMemberId } : {}),
      });
      toast.success("Reservation added to waitlist queue");
      setHoldOpen(false);
      setHoldForm({
        member_id: !isAdmin && allMembers[0]?.id ? allMembers[0].id : "",
        book_id: "",
      });
      loadReservations();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to place reservation"));
    } finally {
      setPlacingHold(false);
    }
  };

  const handleTriggerReminders = async () => {
    try {
      setSendingReminders(true);
      const summary = await triggerOverdueReminders();
      const overdueCount =
        summary?.overdue_notices ?? summary?.overdueNotified ?? summary?.overdue ?? 0;
      const holdCount =
        summary?.hold_expiring_notices ?? summary?.holdsNotified ?? summary?.holds ?? 0;
      await Swal.fire({
        icon: "success",
        title: "Reminders Dispatched",
        text: `Overdue notices queued: ${overdueCount}. Expiring hold notices: ${holdCount}.`,
        timer: 2400,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Reminder Dispatch Failed",
        text: extractErrorMessage(
          err,
          "Unable to send overdue escalation reminders."
        ),
      });
    } finally {
      setSendingReminders(false);
    }
  };

  const handleCancelReservation = async (reservation) => {
    const confirm = await Swal.fire({
      title: "Cancel Reservation?",
      text: `Cancel hold for "${reservation.title || "book"}" (${reservation.full_name || "member"})?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Cancel Hold",
      confirmButtonColor: "#DC2626",
      cancelButtonColor: "#475569",
    });

    if (!confirm.isConfirmed) return;

    try {
      await cancelReservation(reservation.id);
      toast.success("Reservation cancelled");
      loadReservations();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to cancel reservation"));
    }
  };

  const memberOptions = allMembers.map((m) => ({
    value: m.id,
    label: m.member_code ? `[${m.member_code}] ${m.full_name}` : m.full_name,
  }));

  const bookOptions = allBooks.map((b) => ({
    value: b.id,
    label: `${b.title} (${b.available ?? 0}/${b.quantity ?? 0} avail.)`,
  }));

  return (
    <MainLayout>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="block font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Loan Desk
          </span>
          <h1 className="font-head text-[clamp(1.6rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-[var(--text-primary)] mt-1">
            Circulation &amp; Holds
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Barcode checkout, renewals, condition-graded check-ins, lost-item assessment, and waitlist queues
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[4px] p-0.5 h-9"
            role="tablist"
            aria-label="Circulation views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ledger"}
              onClick={() => setActiveTab("ledger")}
              className={`h-full px-3 rounded-[2px] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === "ledger"
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <TbArrowsExchange size={16} strokeWidth={1.6} />
              <span>Circulation Ledger</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "reservations"}
              onClick={() => setActiveTab("reservations")}
              className={`h-full px-3 rounded-[2px] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === "reservations"
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <TbClockHour4 size={16} strokeWidth={1.6} />
              <span>Reservations</span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                ({reservations.filter((r) => ["QUEUED", "READY"].includes(String(r.status || "").toUpperCase())).length})
              </span>
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              disabled={sendingReminders}
              onClick={handleTriggerReminders}
              className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <TbBellRinging size={16} strokeWidth={1.6} />
              <span>
                {sendingReminders ? "Sending..." : "Send Overdue Reminders"}
              </span>
            </button>
          )}

          {activeTab === "ledger" ? (
            isAdmin && (
              <button
                type="button"
                onClick={() => setIssueOpen(true)}
                className="h-9 px-4 rounded-[12px] bg-[#171918] hover:bg-[#2A2D2B] text-[#F7F7F3] dark:bg-[#F7F7F3] dark:hover:bg-[#E5E2D9] dark:text-[#171918] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <TbPlus size={16} strokeWidth={1.6} />
                <span>Issue Book</span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => setHoldOpen(true)}
              className="h-9 px-4 rounded-[12px] bg-[#171918] hover:bg-[#2A2D2B] text-[#F7F7F3] dark:bg-[#F7F7F3] dark:hover:bg-[#E5E2D9] dark:text-[#171918] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <TbPlus size={16} strokeWidth={1.6} />
              <span>Place Hold</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === "ledger" ? (
        <BorrowTable
          borrowings={borrowings}
          onReturn={isAdmin ? handleOpenReturn : null}
          onRenew={handleRenew}
          onMarkLost={isAdmin ? handleMarkLost : null}
        />
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
              <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                <th className="px-4 py-2.5">Book Title</th>
                <th className="px-4 py-2.5">Patron</th>
                <th className="px-4 py-2.5 text-center">Queue Pos.</th>
                <th className="px-4 py-2.5">Assigned Copy</th>
                <th className="px-4 py-2.5 text-center">Expires</th>
                <th className="px-4 py-2.5 text-center">Status</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {reservations.length === 0 ? (
                <tr>
                  <td
                    colSpan="7"
                    className="text-center py-12 px-4 text-[14px] text-[var(--text-muted)]"
                  >
                    No active holds or waitlist reservations.
                  </td>
                </tr>
              ) : (
                reservations.map((res) => {
                  const statusUpper = String(res.status || "").toUpperCase();
                  const canCancel =
                    statusUpper === "QUEUED" || statusUpper === "READY";
                  return (
                    <tr
                      key={res.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors"
                    >
                      <td className="px-4 py-3 text-[14px] font-medium text-[var(--text-primary)]">
                        {res.title || `Book #${res.book_id}`}
                      </td>
                      <td className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
                        {res.full_name || `Member #${res.member_id}`}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                        #{res.queue_position ?? 1}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {res.assigned_copy_barcode ||
                          (res.assigned_copy_id
                            ? `COPY-${res.assigned_copy_id}`
                            : "—")}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {res.expires_at
                          ? String(res.expires_at).slice(0, 10)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <ReservationStatusTag status={res.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canCancel ? (
                          <button
                            type="button"
                            onClick={() => handleCancelReservation(res)}
                            className="h-8 px-2.5 rounded-[4px] border border-[var(--border-hairline)] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <TbX size={14} strokeWidth={1.6} />
                            <span>Cancel</span>
                          </button>
                        ) : (
                          <span className="text-[12px] text-[var(--text-muted)]">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Issue Modal */}
      <BorrowModal
        open={issueOpen}
        title="Issue Book"
        onClose={() => setIssueOpen(false)}
      >
        <BorrowForm
          onSuccess={() => {
            setIssueOpen(false);
            loadBorrowings();
          }}
        />
      </BorrowModal>

      {/* Condition-Aware Return Modal */}
      <BorrowModal
        open={Boolean(returnTarget)}
        title="Check-In & Condition Grading"
        onClose={() => setReturnTarget(null)}
      >
        {returnTarget && (
          <form onSubmit={handleConfirmReturn} className="space-y-4">
            <div className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 space-y-1">
              <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                {returnTarget.title || `Borrowing #${returnTarget.id}`}
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Patron: {returnTarget.full_name || "—"}
              </p>
              {returnTarget.due_date && (
                <p className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
                  Due: {String(returnTarget.due_date).split("T")[0]}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="return-condition-grade"
                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Returned Physical Condition
              </label>
              <select
                id="return-condition-grade"
                value={returnCondition}
                onChange={(e) => setReturnCondition(e.target.value)}
                className="h-9 w-full px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              >
                {CONDITION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-[var(--border-hairline)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[13px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={returning}
                className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
              >
                {returning ? "Processing..." : "Confirm Return"}
              </button>
            </div>
          </form>
        )}
      </BorrowModal>

      {/* Place Hold Modal */}
      <BorrowModal
        open={holdOpen}
        title="Place Waitlist Reservation"
        onClose={() => setHoldOpen(false)}
      >
        <form onSubmit={handlePlaceHold} className="space-y-4">
          {isAdmin && (
            <div>
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                Patron
              </label>
              <Select
                options={memberOptions}
                value={
                  memberOptions.find((o) => o.value === holdForm.member_id) || null
                }
                onChange={(sel) =>
                  setHoldForm((prev) => ({
                    ...prev,
                    member_id: sel ? sel.value : "",
                  }))
                }
                placeholder="Select member..."
                isClearable
                styles={holdSelectStyles}
              />
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
              Catalog Title
            </label>
            <Select
              options={bookOptions}
              value={
                bookOptions.find((o) => o.value === holdForm.book_id) || null
              }
              onChange={(sel) =>
                setHoldForm((prev) => ({
                  ...prev,
                  book_id: sel ? sel.value : "",
                }))
              }
              placeholder="Select book title..."
              isClearable
              styles={holdSelectStyles}
            />
          </div>

          <div className="pt-2 border-t border-[var(--border-hairline)] flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setHoldOpen(false)}
              className="h-9 px-4 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[13px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={placingHold}
              className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {placingHold ? "Submitting..." : "Place Hold"}
            </button>
          </div>
        </form>
      </BorrowModal>
    </MainLayout>
  );
}

export default Borrowings;
