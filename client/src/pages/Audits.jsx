import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import {
  TbPlus,
  TbBarcode,
  TbClipboardCheck,
  TbCheck,
  TbFileAnalytics,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import { getBranches } from "../services/settingsService";
import {
  getInventoryAudits,
  createInventoryAudit,
  scanInventoryAudit,
  completeInventoryAudit,
  getInventoryAuditReport,
} from "../services/engagementService";

function AuditStatusBadge({ status }) {
  const normalized = String(status || "IN_PROGRESS").toUpperCase();
  if (normalized === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 px-2 py-0.5 text-[11px] font-medium text-[#15803D] dark:text-[#34D399]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        COMPLETED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-2 py-0.5 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
      IN PROGRESS
    </span>
  );
}

function Audits() {
  const [audits, setAudits] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [report, setReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const [newAuditForm, setNewAuditForm] = useState({
    title: "",
    branch_id: "",
    scope_category: "",
  });
  const [creating, setCreating] = useState(false);

  const [barcode, setBarcode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [lastScan, setLastScan] = useState(null);

  const loadAudits = async () => {
    try {
      const rows = await getInventoryAudits();
      const list = Array.isArray(rows) ? rows : [];
      setAudits(list);
      return list;
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to load inventory audits"));
      return [];
    }
  };

  const loadReport = async (auditId) => {
    if (!auditId) return;
    try {
      setLoadingReport(true);
      const data = await getInventoryAuditReport(auditId);
      setReport(data || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to load audit report"));
      setReport(null);
    } finally {
      setLoadingReport(false);
    }
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const [auditRows, branchRows] = await Promise.all([
          getInventoryAudits().catch(() => []),
          getBranches().catch(() => []),
        ]);
        if (!active) return;

        const list = Array.isArray(auditRows) ? auditRows : [];
        setAudits(list);
        setBranches(Array.isArray(branchRows) ? branchRows : []);

        if (list.length > 0) {
          setSelectedId(list[0].id);
          const rep = await getInventoryAuditReport(list[0].id).catch(
            () => null
          );
          if (active) setReport(rep);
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

  const handleSelectAudit = async (audit) => {
    setSelectedId(audit.id);
    setLastScan(null);
    await loadReport(audit.id);
  };

  const handleStartAudit = async (e) => {
    e.preventDefault();
    if (!newAuditForm.title.trim()) {
      toast.error("Audit session title is required");
      return;
    }

    try {
      setCreating(true);
      const created = await createInventoryAudit({
        title: newAuditForm.title.trim(),
        branch_id: newAuditForm.branch_id
          ? Number(newAuditForm.branch_id)
          : 1,
        scope_category: newAuditForm.scope_category.trim() || null,
      });
      setNewAuditForm({ title: "", branch_id: "", scope_category: "" });
      toast.success("Stocktake audit session started");
      await loadAudits();
      const createdId = created?.id ?? created?.audit?.id;
      if (createdId) {
        setSelectedId(createdId);
        await loadReport(createdId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to start audit session"));
    } finally {
      setCreating(false);
    }
  };

  const handleScanBarcode = async (e) => {
    e.preventDefault();
    const code = barcode.trim();
    if (!selectedId || !code) return;

    try {
      setScanning(true);
      const result = await scanInventoryAudit(selectedId, code);
      setLastScan(result);
      setBarcode("");
      const status = String(
        result?.discrepancy_status || result?.scan?.discrepancy_status || "FOUND"
      ).toUpperCase();
      toast.success(`Scanned ${code} — ${status}`);
      await Promise.all([loadAudits(), loadReport(selectedId)]);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Failed to record barcode scan"));
    } finally {
      setScanning(false);
    }
  };

  const handleCompleteAudit = async () => {
    if (!selectedId) return;
    const confirm = await Swal.fire({
      title: "Complete Stocktake Audit?",
      text: "Finalize this audit session and lock reconciliation counts.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Complete Audit",
      confirmButtonColor: "#1D4ED8",
      cancelButtonColor: "#475569",
    });
    if (!confirm.isConfirmed) return;

    try {
      await completeInventoryAudit(selectedId);
      toast.success("Audit session completed");
      await Promise.all([loadAudits(), loadReport(selectedId)]);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to complete audit"));
    }
  };

  const selectedAudit = audits.find((a) => Number(a.id) === Number(selectedId));
  const isCompleted =
    String(selectedAudit?.status || "").toUpperCase() === "COMPLETED";

  const foundRows = Array.isArray(report?.found) ? report.found : [];
  const misplacedRows = Array.isArray(report?.misplaced)
    ? report.misplaced
    : [];
  const missingRows = Array.isArray(report?.missing) ? report.missing : [];
  const unexpectedRows = Array.isArray(report?.unexpected)
    ? report.unexpected
    : [];

  return (
    <MainLayout>
      <div className="mb-6">
        <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          Inventory Stocktake Audits
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)] mt-1">
          Physical shelf verification, continuous barcode scanning, and discrepancy reconciliation
        </p>
      </div>

      {/* Start New Audit Session */}
      <form
        onSubmit={handleStartAudit}
        className="mb-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 grid grid-cols-1 sm:grid-cols-[1fr_200px_200px_auto] gap-3 items-end"
      >
        <div>
          <label
            htmlFor="audit-title"
            className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
          >
            New Audit Session Title
          </label>
          <input
            id="audit-title"
            type="text"
            required
            placeholder="e.g. Q4 Engineering Stack Audit"
            value={newAuditForm.title}
            onChange={(e) =>
              setNewAuditForm((prev) => ({ ...prev, title: e.target.value }))
            }
            className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label
            htmlFor="audit-branch"
            className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
          >
            Branch
          </label>
          <select
            id="audit-branch"
            value={newAuditForm.branch_id}
            onChange={(e) =>
              setNewAuditForm((prev) => ({
                ...prev,
                branch_id: e.target.value,
              }))
            }
            className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
          >
            <option value="">Main Branch</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name} ({branch.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="audit-category"
            className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
          >
            Scope Category (Optional)
          </label>
          <input
            id="audit-category"
            type="text"
            placeholder="All categories if blank"
            value={newAuditForm.scope_category}
            onChange={(e) =>
              setNewAuditForm((prev) => ({
                ...prev,
                scope_category: e.target.value,
              }))
            }
            className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB]"
          />
        </div>

        <button
          type="submit"
          disabled={creating}
          className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <TbPlus size={16} strokeWidth={1.6} />
          <span>{creating ? "Starting..." : "Start Audit"}</span>
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Session List */}
        <div className="lg:col-span-4 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden self-start">
          <div className="px-4 py-3 bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              <TbClipboardCheck size={16} strokeWidth={1.6} />
              <span>Audit Sessions</span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {audits.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] max-h-[520px] overflow-y-auto">
            {audits.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-[var(--text-muted)]">
                No audit sessions started yet.
              </div>
            ) : (
              audits.map((audit) => {
                const isSelected = Number(audit.id) === Number(selectedId);
                return (
                  <button
                    key={audit.id}
                    type="button"
                    onClick={() => handleSelectAudit(audit)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer border-l-2 ${
                      isSelected
                        ? "bg-[var(--bg-elevated)] border-[#2563EB]"
                        : "border-transparent hover:bg-[var(--bg-elevated)]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                        {audit.title}
                      </span>
                      <AuditStatusBadge status={audit.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                      <span>{audit.scope_category || "All Categories"}</span>
                      <span>{audit.scan_count ?? 0} scans</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active Session Scanner & Reconciliation Report */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedAudit ? (
            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-12 text-center text-[14px] text-[var(--text-muted)]">
              Select or start an audit session to scan barcodes and review discrepancies.
            </div>
          ) : (
            <>
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                        {selectedAudit.title}
                      </h2>
                      <AuditStatusBadge status={selectedAudit.status} />
                    </div>
                    <p className="font-mono text-[12px] text-[var(--text-muted)] mt-0.5">
                      Session #{selectedAudit.id} · Scope:{" "}
                      {selectedAudit.scope_category || "All Categories"}
                    </p>
                  </div>

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={handleCompleteAudit}
                      className="h-9 px-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <TbCheck size={16} strokeWidth={1.6} />
                      <span>Complete Audit</span>
                    </button>
                  )}
                </div>

                <form
                  onSubmit={handleScanBarcode}
                  className="flex flex-wrap items-center gap-2.5"
                >
                  <div className="relative flex-1 min-w-[220px]">
                    <TbBarcode
                      size={16}
                      strokeWidth={1.6}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                    />
                    <input
                      type="text"
                      disabled={isCompleted || scanning}
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="Scan or enter copy barcode (e.g. ACC-1-1)..."
                      className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] disabled:opacity-50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isCompleted || scanning || !barcode.trim()}
                    className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {scanning ? "Scanning..." : "Record Scan"}
                  </button>
                </form>

                {lastScan && (
                  <div className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px] font-mono flex items-center justify-between gap-2">
                    <span className="text-[var(--text-primary)]">
                      Last scan: {lastScan.scanned_barcode || barcode}
                    </span>
                    <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px]">
                      {lastScan.discrepancy_status || "FOUND"}
                    </span>
                  </div>
                )}
              </div>

              {/* Reconciliation KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 border-l-2 border-l-[#15803D]">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    Found
                  </span>
                  <div className="text-[24px] font-semibold tabular-nums font-mono text-[#15803D] dark:text-[#34D399] mt-1">
                    {foundRows.length}
                  </div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 border-l-2 border-l-[#D97706]">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    Misplaced
                  </span>
                  <div className="text-[24px] font-semibold tabular-nums font-mono text-[#B45309] dark:text-[#FBBF24] mt-1">
                    {misplacedRows.length}
                  </div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 border-l-2 border-l-[#DC2626]">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    Missing
                  </span>
                  <div className="text-[24px] font-semibold tabular-nums font-mono text-[#B91C1C] dark:text-[#F87171] mt-1">
                    {missingRows.length}
                  </div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 border-l-2 border-l-[#475569]">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    Unexpected
                  </span>
                  <div className="text-[24px] font-semibold tabular-nums font-mono text-[var(--text-primary)] mt-1">
                    {unexpectedRows.length}
                  </div>
                </div>
              </div>

              {/* Discrepancy Tables */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
                <div className="px-4 py-3 bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                  <TbFileAnalytics size={16} strokeWidth={1.6} />
                  <span>Discrepancy Reconciliation Report</span>
                </div>

                {loadingReport ? (
                  <div className="p-8 text-center font-mono text-[12px] text-[var(--text-muted)]">
                    Loading reconciliation report...
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {[
                      { label: "Missing (Expected On Shelf)", rows: missingRows, tag: "MISSING" },
                      { label: "Misplaced (Wrong Scope/Branch)", rows: misplacedRows, tag: "MISPLACED" },
                      { label: "Unexpected (Unknown or Issued)", rows: unexpectedRows, tag: "UNEXPECTED" },
                      { label: "Found On Shelf", rows: foundRows, tag: "FOUND" },
                    ].map((group) => (
                      <div key={group.tag} className="p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                            {group.label}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                            {group.rows.length}
                          </span>
                        </div>
                        {group.rows.length === 0 ? (
                          <p className="text-[12px] text-[var(--text-muted)]">
                            None recorded.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {group.rows.map((row, idx) => (
                              <div
                                key={`${group.tag}-${row.id || row.barcode || row.scanned_barcode || idx}`}
                                className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                              >
                                <div className="min-w-0">
                                  <div className="font-mono tabular-nums font-medium text-[var(--text-primary)] truncate">
                                    {row.barcode || row.scanned_barcode}
                                  </div>
                                  {row.title && (
                                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                      {row.title}
                                    </div>
                                  )}
                                </div>
                                <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                                  {row.shelf_location || row.category || group.tag}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </MainLayout>
  );
}

export default Audits;
