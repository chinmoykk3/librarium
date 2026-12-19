import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import Swal from "sweetalert2";
import {
  TbX,
  TbIdBadge2,
  TbDownload,
  TbPrinter,
  TbBan,
  TbRefresh,
} from "react-icons/tb";
import { toast } from "react-toastify";

import LibrariumLogo from "../layout/LibrariumLogo";
import BarcodeSvg from "../common/BarcodeSvg";
import { extractErrorMessage } from "../../api/axios";
import {
  getMemberCards,
  issueMemberCard,
  revokeMemberCard,
  downloadMemberCardPdf,
} from "../../services/memberService";

const ISSUE_REASONS = [
  { value: "NEW_ENROLLMENT", label: "New Enrollment" },
  { value: "RENEWAL", label: "Term Renewal" },
  { value: "LOST_REPLACEMENT", label: "Lost Card Replacement" },
  { value: "DAMAGED_REPLACEMENT", label: "Damaged Card Replacement" },
  { value: "NAME_UPDATE", label: "Patron Record Update" },
  { value: "REISSUE", label: "Administrative Reissue" },
];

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

function defaultExpiryDate() {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

function MemberCardModal({ open, member, onClose, onUpdated }) {
  const [loading, setLoading] = useState(false);
  const [cardData, setCardData] = useState(null);
  const [issuing, setIssuing] = useState(false);

  const [issueReason, setIssueReason] = useState("NEW_ENROLLMENT");
  const [expiresAt, setExpiresAt] = useState(defaultExpiryDate);
  const [reissueFeeRupees, setReissueFeeRupees] = useState("0");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open || !member?.id) return;
    let active = true;

    const load = async () => {
      try {
        setLoading(true);
        const data = await getMemberCards(member.id);
        if (active) {
          setCardData(data);
          setIssueReason(data?.active_card ? "REISSUE" : "NEW_ENROLLMENT");
          if (data?.member?.expiry_date) {
            setExpiresAt(String(data.member.expiry_date).slice(0, 10));
          } else {
            setExpiresAt(defaultExpiryDate());
          }
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, "Unable to load member cards"));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [open, member?.id]);

  if (!open || !member) return null;

  const refreshCards = async () => {
    const data = await getMemberCards(member.id);
    setCardData(data);
    setIssueReason(data?.active_card ? "REISSUE" : "NEW_ENROLLMENT");
    onUpdated?.();
  };

  const handleIssueCard = async (e) => {
    e.preventDefault();
    const feeRupees = Number(reissueFeeRupees) || 0;
    if (feeRupees < 0) {
      toast.error("Replacement fee cannot be negative");
      return;
    }

    try {
      setIssuing(true);
      const res = await issueMemberCard(member.id, {
        issue_reason: issueReason,
        expires_at: expiresAt || null,
        reissue_fee_paise: Math.round(feeRupees * 100),
        notes: notes.trim() || null,
      });
      toast.success(
        `Identity card ${res?.card?.card_number || ""} issued successfully`
      );
      setNotes("");
      setReissueFeeRupees("0");
      await refreshCards();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to issue identity card"));
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async (card) => {
    const result = await Swal.fire({
      title: `Revoke Card ${card.card_number}?`,
      text: "Mark this identity card as lost, damaged, or revoked. It will fail barcode scans immediately.",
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

    if (!result.isConfirmed) return;

    try {
      await revokeMemberCard(card.id, {
        status: result.value || "REVOKED",
        reason: `Marked ${result.value || "REVOKED"} from ID card manager`,
      });
      toast.success("Identity card revoked");
      await refreshCards();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to revoke card"));
    }
  };

  const handleDownloadPdf = async (cardId = null) => {
    try {
      await downloadMemberCardPdf(
        member.id,
        activeCard?.card_number || member.member_code,
        cardId
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to download ID card PDF"));
    }
  };

  const activeCard = cardData?.active_card || null;
  const historyCards = cardData?.cards || [];
  const resolvedMember = cardData?.member || member;
  const displayBarcode =
    activeCard?.barcode_value ||
    resolvedMember.member_code ||
    `LIB-${resolvedMember.id}`;
  const displayCardNo =
    activeCard?.card_number ||
    resolvedMember.member_code ||
    `LIB-${resolvedMember.id}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[6px] shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <TbIdBadge2
              size={20}
              strokeWidth={1.6}
              className="text-[#1D4ED8] dark:text-[#60A5FA] shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)] truncate">
                Patron Identity Card — {resolvedMember.full_name}
              </h2>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                {resolvedMember.member_code || `ID #${resolvedMember.id}`} ·{" "}
                {resolvedMember.tier_name ||
                  resolvedMember.membership_type ||
                  "Standard"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-[4px] border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <TbX size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {loading && !cardData ? (
            <div className="py-10 text-center font-mono text-[12px] text-[var(--text-muted)]">
              Loading identity card registry...
            </div>
          ) : (
            <>
              {/* Visual Card Preview + Issue/Reissue Form */}
              <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-6 items-start">
                {/* Digital ID Card Preview */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                      {activeCard
                        ? "Active Physical ID Card Preview"
                        : "Draft Card Preview (Not Yet Issued)"}
                    </span>
                    {activeCard ? (
                      <CardStatusTag status={activeCard.status} />
                    ) : (
                      <span className="rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-2 py-0.5 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
                        UNISSUED
                      </span>
                    )}
                  </div>

                  <div className="rounded-[6px] border border-[#334155] bg-[#FFFFFF] text-[#0F172A] overflow-hidden">
                    <div className="bg-[#0F172A] text-[#F8FAFC] px-4 py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <LibrariumLogo size={18} className="text-[#60A5FA]" />
                        <span className="font-serif text-[13px] font-semibold tracking-tight">
                          LIBRARIUM
                        </span>
                      </div>
                      <span className="font-mono text-[10px] tracking-[0.08em] text-[#94A3B8]">
                        PATRON IDENTITY CARD
                      </span>
                    </div>

                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-[16px] font-bold text-[#0F172A] truncate">
                            {resolvedMember.full_name}
                          </h3>
                          <p className="font-mono text-[12px] font-semibold text-[#1D4ED8] mt-0.5">
                            {resolvedMember.member_code ||
                              `LIB-${resolvedMember.id}`}{" "}
                            · {displayCardNo}
                          </p>
                          <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                            <div>
                              <span className="block text-[9px] uppercase tracking-[0.06em] text-[#64748B]">
                                Tier
                              </span>
                              <span className="font-medium text-[#0F172A]">
                                {resolvedMember.tier_name ||
                                  resolvedMember.membership_type ||
                                  "Standard"}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[9px] uppercase tracking-[0.06em] text-[#64748B]">
                                Branch
                              </span>
                              <span className="font-medium text-[#0F172A]">
                                {resolvedMember.branch_code || "MAIN"}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[9px] uppercase tracking-[0.06em] text-[#64748B]">
                                Valid Until
                              </span>
                              <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                                {activeCard?.expires_at
                                  ? String(activeCard.expires_at).slice(0, 10)
                                  : resolvedMember.expiry_date
                                  ? String(resolvedMember.expiry_date).slice(0, 10)
                                  : "N/A"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="p-1.5 border border-[#E2E8F0] rounded-[4px] bg-white shrink-0">
                          <QRCode value={displayBarcode} size={62} />
                        </div>
                      </div>

                      <BarcodeSvg value={displayBarcode} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(activeCard?.id || null)}
                      className="h-9 px-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <TbDownload size={16} strokeWidth={1.6} />
                      <span>Download PDF Card</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="h-9 px-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <TbPrinter size={16} strokeWidth={1.6} />
                      <span>Print</span>
                    </button>
                  </div>
                </div>

                {/* Issue / Reissue Card Form */}
                <form
                  onSubmit={handleIssueCard}
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 space-y-3.5"
                >
                  <div className="pb-2 border-b border-[var(--border-hairline)]">
                    <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                      {activeCard
                        ? "Reissue Identity Card"
                        : "Issue New Identity Card"}
                    </h3>
                    <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                      {activeCard
                        ? "Generates a fresh Code-128 barcode and automatically revokes the current active card."
                        : "Assigns a tracked card number and scannable Code-128 barcode."}
                    </p>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                      Issue Reason
                    </label>
                    <select
                      value={issueReason}
                      onChange={(e) => setIssueReason(e.target.value)}
                      className="h-9 w-full rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                    >
                      {ISSUE_REASONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="date"
                        value={expiresAt}
                        onChange={(e) => setExpiresAt(e.target.value)}
                        className="h-9 w-full rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 font-mono text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                      />
                    </div>

                    <div>
                      <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                        Reissue Fee (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={reissueFeeRupees}
                        onChange={(e) => setReissueFeeRupees(e.target.value)}
                        className="h-9 w-full rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 font-mono text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                      Desk Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Verified student enrollment slip"
                      className="h-9 w-full rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={issuing}
                    className="h-9 w-full rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <TbRefresh size={16} strokeWidth={1.6} />
                    <span>
                      {issuing
                        ? "Issuing Card..."
                        : activeCard
                        ? "Reissue & Revoke Previous"
                        : "Issue Identity Card"}
                    </span>
                  </button>
                </form>
              </div>

              {/* Card Issuance History */}
              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-2.5">
                  Card Issuance History ({historyCards.length})
                </h3>

                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                      <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                        <th className="px-3.5 py-2">Card #</th>
                        <th className="px-3.5 py-2">Barcode</th>
                        <th className="px-3.5 py-2">Reason</th>
                        <th className="px-3.5 py-2">Issued</th>
                        <th className="px-3.5 py-2">Expires</th>
                        <th className="px-3.5 py-2">Status</th>
                        <th className="px-3.5 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyCards.length === 0 ? (
                        <tr>
                          <td
                            colSpan="7"
                            className="py-6 text-center text-[13px] text-[var(--text-muted)]"
                          >
                            No identity cards have been formally issued for this patron yet.
                          </td>
                        </tr>
                      ) : (
                        historyCards.map((card) => (
                          <tr
                            key={card.id}
                            className="border-b border-[var(--border-hairline)] last:border-b-0 text-[13px]"
                          >
                            <td className="px-3.5 py-2.5 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                              {card.card_number}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[12px] text-[var(--text-secondary)]">
                              {card.barcode_value}
                            </td>
                            <td className="px-3.5 py-2.5 text-[12px] text-[var(--text-secondary)]">
                              {card.issue_reason}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                              {card.issued_at
                                ? String(card.issued_at).slice(0, 10)
                                : "—"}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                              {card.expires_at
                                ? String(card.expires_at).slice(0, 10)
                                : "—"}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <CardStatusTag status={card.status} />
                            </td>
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadPdf(card.id)}
                                  className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                                  title="Download PDF"
                                >
                                  <TbDownload size={14} strokeWidth={1.6} />
                                </button>
                                {card.status === "ACTIVE" && (
                                  <button
                                    type="button"
                                    onClick={() => handleRevoke(card)}
                                    className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 cursor-pointer"
                                    title="Revoke / Mark Lost"
                                  >
                                    <TbBan size={14} strokeWidth={1.6} />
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default MemberCardModal;
