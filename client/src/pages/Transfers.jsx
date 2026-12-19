import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import {
  TbTruckDelivery,
  TbSend,
  TbCheck,
  TbX,
  TbSearch,
  TbBarcode,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import { getBranches } from "../services/settingsService";
import { getCopyByBarcode } from "../services/bookService";
import {
  getTransfers,
  createTransfer,
  dispatchTransfer,
  receiveTransfer,
  cancelTransfer,
} from "../services/phase2Service";

function TransferStatusTag({ status }) {
  const normalized = String(status || "REQUESTED").toUpperCase();
  if (normalized === "RECEIVED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-2 py-0.5 text-[11px] font-medium text-[#15803D] dark:text-[#34D399]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        RECEIVED
      </span>
    );
  }
  if (normalized === "CANCELLED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-2 py-0.5 text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B91C1C] dark:bg-[#F87171]" />
        CANCELLED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-2 py-0.5 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
      {normalized.replace("_", " ")}
    </span>
  );
}

function Transfers() {
  const [transfers, setTransfers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [form, setForm] = useState({
    copy_barcode: "",
    to_branch_id: "",
    reason: "",
  });
  const [copyInfo, setCopyInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadTransfers = async (qVal = search, stVal = statusFilter) => {
    try {
      const rows = await getTransfers({
        q: qVal.trim() || undefined,
        status: stVal || undefined,
        limit: 100,
      });
      setTransfers(Array.isArray(rows) ? rows : rows?.items ?? []);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to load inter-branch transfers"));
    }
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const [trRows, brRows] = await Promise.all([
          getTransfers({ limit: 100 }).catch(() => []),
          getBranches().catch(() => []),
        ]);
        if (!active) return;
        setTransfers(Array.isArray(trRows) ? trRows : trRows?.items ?? []);
        const branchList = Array.isArray(brRows) ? brRows : [];
        setBranches(branchList);
        if (branchList.length > 1) {
          setForm((prev) => ({
            ...prev,
            to_branch_id: String(branchList[1].id),
          }));
        }
      } catch (err) {
        console.error(err);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  const handleLookupCopy = async () => {
    const code = form.copy_barcode.trim();
    if (!code) return;
    try {
      const copy = await getCopyByBarcode(code);
      setCopyInfo(copy);
    } catch (err) {
      setCopyInfo(null);
      toast.error(extractErrorMessage(err, "Copy barcode not found"));
    }
  };

  const handleCreateTransfer = async (e) => {
    e.preventDefault();
    if (!form.copy_barcode.trim() || !form.to_branch_id) {
      toast.error("Copy barcode and destination branch are required");
      return;
    }
    try {
      setSubmitting(true);
      await createTransfer({
        copy_barcode: form.copy_barcode.trim(),
        to_branch_id: Number(form.to_branch_id),
        reason: form.reason.trim() || null,
      });
      toast.success("Inter-branch transfer requested");
      setForm((prev) => ({ ...prev, copy_barcode: "", reason: "" }));
      setCopyInfo(null);
      await loadTransfers();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to create transfer"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatch = async (item) => {
    try {
      await dispatchTransfer(item.id, { status: "IN_TRANSIT" });
      toast.success(`Transfer ${item.transfer_code} dispatched`);
      await loadTransfers();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to dispatch transfer"));
    }
  };

  const handleReceive = async (item) => {
    try {
      const res = await receiveTransfer(item.id, {});
      toast.success(
        res?.assigned_hold
          ? `Received at ${item.to_branch_name} and assigned to queued hold`
          : `Received at ${item.to_branch_name}`
      );
      await loadTransfers();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to receive transfer"));
    }
  };

  const handleCancel = async (item) => {
    const confirm = await Swal.fire({
      title: `Cancel ${item.transfer_code}?`,
      text: "Restores copy availability at the origin branch.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Cancel Transfer",
      confirmButtonColor: "#DC2626",
      cancelButtonColor: "#475569",
    });
    if (!confirm.isConfirmed) return;

    try {
      await cancelTransfer(item.id, "Cancelled from transfers console");
      toast.success("Transfer cancelled");
      await loadTransfers();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to cancel transfer"));
    }
  };

  return (
    <MainLayout>
      <div className="pb-6 mb-6 border-b border-[var(--border-hairline)]">
        <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          Inter-Branch Transfers
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)] mt-1">
          Move physical catalog copies across library branches with transit tracking and automatic hold fulfillment
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6 items-start">
        {/* Request Transfer Form */}
        <form
          onSubmit={handleCreateTransfer}
          className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
            <TbTruckDelivery
              size={18}
              strokeWidth={1.6}
              className="text-[#1D4ED8] dark:text-[#60A5FA]"
            />
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Request Copy Transfer
            </h2>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
              Copy Barcode
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <TbBarcode
                  size={16}
                  strokeWidth={1.6}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                />
                <input
                  type="text"
                  value={form.copy_barcode}
                  onChange={(e) => {
                    setCopyInfo(null);
                    setForm((prev) => ({ ...prev, copy_barcode: e.target.value }));
                  }}
                  placeholder="e.g. ACC-1-1"
                  className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                />
              </div>
              <button
                type="button"
                onClick={handleLookupCopy}
                className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer"
              >
                Lookup
              </button>
            </div>

            {copyInfo && (
              <div className="mt-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px]">
                <div className="font-medium text-[var(--text-primary)] truncate">
                  {copyInfo.title || copyInfo.book_title}
                </div>
                <div className="font-mono text-[11px] text-[var(--text-muted)] mt-0.5">
                  Branch: {copyInfo.branch_name || copyInfo.branch_code || `#${copyInfo.branch_id}`} · {copyInfo.status}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
              Destination Branch
            </label>
            <select
              value={form.to_branch_id}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, to_branch_id: e.target.value }))
              }
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
            >
              <option value="">Select destination branch...</option>
              {branches.map((br) => (
                <option key={br.id} value={br.id}>
                  [{br.code}] {br.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
              Transfer Reason (Optional)
            </label>
            <input
              type="text"
              value={form.reason}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, reason: e.target.value }))
              }
              placeholder="e.g. Patron hold pickup at Annex"
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-9 w-full rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? "Requesting..." : "Initiate Transfer"}
          </button>
        </form>

        {/* Transfers Ledger */}
        <div className="space-y-4">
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
                  if (e.key === "Enter") loadTransfers(e.target.value, statusFilter);
                }}
                placeholder="Search transfer #, barcode, title..."
                className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                loadTransfers(search, e.target.value);
              }}
              className="h-9 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
            >
              <option value="">All Statuses</option>
              <option value="REQUESTED">REQUESTED</option>
              <option value="DISPATCHED">DISPATCHED</option>
              <option value="IN_TRANSIT">IN TRANSIT</option>
              <option value="RECEIVED">RECEIVED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">Transfer #</th>
                  <th className="px-4 py-2.5">Book &amp; Barcode</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {transfers.length === 0 ? (
                  <tr>
                    <td
                      colSpan="5"
                      className="py-12 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No inter-branch copy transfers recorded.
                    </td>
                  </tr>
                ) : (
                  transfers.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors text-[13px]"
                    >
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                        {item.transfer_code}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">
                          {item.book_title}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">
                          {item.copy_barcode}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-[var(--text-secondary)]">
                        {item.from_branch_code || item.from_branch_name} →{" "}
                        <span className="font-medium text-[var(--text-primary)]">
                          {item.to_branch_code || item.to_branch_name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <TransferStatusTag status={item.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.status === "REQUESTED" && (
                            <button
                              type="button"
                              onClick={() => handleDispatch(item)}
                              className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <TbSend size={14} strokeWidth={1.6} />
                              <span>Dispatch</span>
                            </button>
                          )}

                          {["REQUESTED", "DISPATCHED", "IN_TRANSIT"].includes(
                            item.status
                          ) && (
                            <button
                              type="button"
                              onClick={() => handleReceive(item)}
                              className="h-8 px-2.5 rounded-[4px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 text-[#15803D] dark:text-[#34D399] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <TbCheck size={14} strokeWidth={1.6} />
                              <span>Receive</span>
                            </button>
                          )}

                          {["REQUESTED", "DISPATCHED"].includes(item.status) && (
                            <button
                              type="button"
                              onClick={() => handleCancel(item)}
                              className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FECACA] dark:hover:border-[#7F1D1D] cursor-pointer"
                              title="Cancel transfer"
                            >
                              <TbX size={14} strokeWidth={1.6} />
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
      </div>
    </MainLayout>
  );
}

export default Transfers;
