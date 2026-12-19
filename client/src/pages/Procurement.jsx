import { useEffect, useState } from "react";
import {
  TbShoppingCart,
  TbBuildingStore,
  TbWallet,
  TbPackageImport,
  TbNews,
  TbPlus,
  TbCheck,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import { getBooks } from "../services/bookService";
import {
  getVendors,
  createVendor,
  getBudgets,
  getPurchaseOrders,
  createPurchaseOrder,
  updatePurchaseOrderStatus,
  receivePurchaseOrder,
  getSerials,
  getSerialIssues,
  addSerialIssue,
  updateSerialIssue,
} from "../services/phase3Service";

const formatINR = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

function Procurement() {
  const [tab, setTab] = useState("orders");
  const [vendors, setVendors] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [orders, setOrders] = useState([]);
  const [books, setBooks] = useState([]);
  const [serials, setSerials] = useState([]);
  const [selectedSerial, setSelectedSerial] = useState(null);
  const [serialIssues, setSerialIssues] = useState([]);

  const [poForm, setPoForm] = useState({
    vendor_id: "",
    budget_id: "",
    book_id: "",
    quantity_ordered: "2",
    unit_cost_rupees: "450",
    notes: "",
  });

  const [vendorForm, setVendorForm] = useState({
    code: "",
    name: "",
    contact_person: "",
    email: "",
  });

  const [issueForm, setIssueForm] = useState({
    volume_no: "",
    issue_no: "",
    expected_date: new Date().toISOString().slice(0, 10),
  });

  const reloadProcurement = async () => {
    try {
      const [v, b, po, ser] = await Promise.all([
        getVendors().catch(() => []),
        getBudgets().catch(() => []),
        getPurchaseOrders().catch(() => []),
        getSerials().catch(() => []),
      ]);
      setVendors(Array.isArray(v) ? v : []);
      setBudgets(Array.isArray(b) ? b : []);
      setOrders(Array.isArray(po) ? po : []);
      setSerials(Array.isArray(ser) ? ser : []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [v, b, po, ser, bkRes] = await Promise.all([
          getVendors().catch(() => []),
          getBudgets().catch(() => []),
          getPurchaseOrders().catch(() => []),
          getSerials().catch(() => []),
          getBooks().catch(() => ({ data: [] })),
        ]);
        if (!active) return;
        const vList = Array.isArray(v) ? v : [];
        const bList = Array.isArray(b) ? b : [];
        const bkList = bkRes?.data?.data ?? bkRes?.data ?? [];
        setVendors(vList);
        setBudgets(bList);
        setOrders(Array.isArray(po) ? po : []);
        setSerials(Array.isArray(ser) ? ser : []);
        setBooks(Array.isArray(bkList) ? bkList : []);
        setPoForm((prev) => ({
          ...prev,
          vendor_id: vList[0]?.id ? String(vList[0].id) : "",
          budget_id: bList[0]?.id ? String(bList[0].id) : "",
          book_id: bkList[0]?.id ? String(bkList[0].id) : "",
        }));
      } catch (err) {
        console.error(err);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleCreatePo = async (e) => {
    e.preventDefault();
    if (!poForm.vendor_id || !poForm.book_id) {
      toast.error("Select a vendor and catalog book");
      return;
    }
    try {
      await createPurchaseOrder({
        vendor_id: Number(poForm.vendor_id),
        budget_id: poForm.budget_id ? Number(poForm.budget_id) : null,
        notes: poForm.notes.trim() || null,
        items: [
          {
            book_id: Number(poForm.book_id),
            quantity_ordered: Number(poForm.quantity_ordered) || 1,
            unit_cost_paise: Math.round((Number(poForm.unit_cost_rupees) || 0) * 100),
          },
        ],
      });
      toast.success("Purchase order created");
      setPoForm((prev) => ({ ...prev, notes: "" }));
      await reloadProcurement();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to create purchase order"));
    }
  };

  const handleReceiveGrn = async (po) => {
    try {
      const res = await receivePurchaseOrder(po.id, {});
      toast.success(
        `GRN received: ${res?.copies_created?.length || 0} barcoded copies added to inventory`
      );
      await reloadProcurement();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to receive GRN"));
    }
  };

  const handleCreateVendor = async (e) => {
    e.preventDefault();
    try {
      await createVendor(vendorForm);
      toast.success("Vendor added");
      setVendorForm({ code: "", name: "", contact_person: "", email: "" });
      await reloadProcurement();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to add vendor"));
    }
  };

  const handleSelectSerial = async (sub) => {
    setSelectedSerial(sub);
    try {
      const rows = await getSerialIssues(sub.id);
      setSerialIssues(Array.isArray(rows) ? rows : []);
    } catch {
      setSerialIssues([]);
    }
  };

  const handleAddSerialIssue = async (e) => {
    e.preventDefault();
    if (!selectedSerial || !issueForm.issue_no.trim()) return;
    try {
      await addSerialIssue(selectedSerial.id, issueForm);
      toast.success("Serial issue logged");
      setIssueForm((prev) => ({ ...prev, issue_no: "" }));
      await handleSelectSerial(selectedSerial);
      await reloadProcurement();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to log issue"));
    }
  };

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Procurement, Budgets &amp; Serials
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Vendor supply chain, fund encumbrances, Purchase Orders with GRN copy generation, and periodicals
          </p>
        </div>

        <div className="inline-flex rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
          {[
            { id: "orders", label: "Purchase Orders", icon: TbShoppingCart },
            { id: "budgets", label: "Budgets & Vendors", icon: TbWallet },
            { id: "serials", label: "Serials / Journals", icon: TbNews },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  tab === item.id
                    ? "bg-[#1D4ED8] dark:bg-[#2563EB] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon size={15} strokeWidth={1.6} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === "orders" && (
        <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6 items-start">
          <form
            onSubmit={handleCreatePo}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-3.5"
          >
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)] pb-2 border-b border-[var(--border-hairline)]">
              Create Purchase Order
            </h2>

            <div>
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                Vendor
              </label>
              <select
                value={poForm.vendor_id}
                onChange={(e) => setPoForm((p) => ({ ...p, vendor_id: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)]"
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    [{v.code}] {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                Budget Fund
              </label>
              <select
                value={poForm.budget_id}
                onChange={(e) => setPoForm((p) => ({ ...p, budget_id: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)]"
              >
                <option value="">No linked budget</option>
                {budgets.map((b) => (
                  <option key={b.id} value={b.id}>
                    [{b.fund_code}] {b.department}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                Catalog Title
              </label>
              <select
                value={poForm.book_id}
                onChange={(e) => setPoForm((p) => ({ ...p, book_id: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)]"
              >
                {books.slice(0, 100).map((bk) => (
                  <option key={bk.id} value={bk.id}>
                    {bk.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  value={poForm.quantity_ordered}
                  onChange={(e) =>
                    setPoForm((p) => ({ ...p, quantity_ordered: e.target.value }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px] text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                  Unit Cost (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={poForm.unit_cost_rupees}
                  onChange={(e) =>
                    setPoForm((p) => ({ ...p, unit_cost_rupees: e.target.value }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px] text-[var(--text-primary)]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="h-9 w-full rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <TbPlus size={16} strokeWidth={1.6} />
              <span>Create PO</span>
            </button>
          </form>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">PO #</th>
                  <th className="px-4 py-2.5">Vendor &amp; Items</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-12 text-center text-[13px] text-[var(--text-muted)]">
                      No purchase orders created yet.
                    </td>
                  </tr>
                ) : (
                  orders.map((po) => (
                    <tr
                      key={po.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 text-[13px]"
                    >
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                        {po.po_number}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">
                          {po.vendor_name}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {(po.items || [])
                            .map((i) => `${i.book_title} (${i.quantity_received}/${i.quantity_ordered})`)
                            .join(", ")}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {formatINR(po.total_paise)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px]">
                          {po.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {po.status === "DRAFT" && (
                            <button
                              type="button"
                              onClick={() =>
                                updatePurchaseOrderStatus(po.id, "APPROVED").then(reloadProcurement)
                              }
                              className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[12px] cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {["DRAFT", "APPROVED", "SENT", "PARTIALLY_RECEIVED"].includes(
                            po.status
                          ) && (
                            <button
                              type="button"
                              onClick={() => handleReceiveGrn(po)}
                              className="h-8 px-2.5 rounded-[4px] border border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 text-[#15803D] dark:text-[#34D399] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <TbPackageImport size={14} strokeWidth={1.6} />
                              <span>Receive GRN</span>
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

      {tab === "budgets" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {budgets.map((b) => {
              const alloc = Number(b.allocated_paise || 1);
              const spentPct = Math.min(100, Math.round((Number(b.spent_paise || 0) / alloc) * 100));
              return (
                <div
                  key={b.id}
                  className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono text-[11px] text-[#1D4ED8] dark:text-[#60A5FA]">
                        {b.fund_code} · {b.fiscal_year}
                      </span>
                      <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {b.department}
                      </h3>
                    </div>
                    <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatINR(b.allocated_paise)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-[1px] bg-[var(--bg-elevated)] overflow-hidden">
                    <div className="h-full bg-[#2563EB]" style={{ width: `${spentPct}%` }} />
                  </div>
                  <div className="flex justify-between font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                    <span>Encumbered: {formatINR(b.encumbered_paise)}</span>
                    <span>Spent: {formatINR(b.spent_paise)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-6 items-start">
            <form
              onSubmit={handleCreateVendor}
              className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-3"
            >
              <div className="flex items-center gap-2 pb-2 border-b border-[var(--border-hairline)]">
                <TbBuildingStore size={17} strokeWidth={1.6} />
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Register Vendor
                </h3>
              </div>
              <input
                type="text"
                required
                placeholder="Vendor Code (e.g. VND-SAGE)"
                value={vendorForm.code}
                onChange={(e) => setVendorForm((p) => ({ ...p, code: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px] text-[var(--text-primary)]"
              />
              <input
                type="text"
                required
                placeholder="Vendor Name"
                value={vendorForm.name}
                onChange={(e) => setVendorForm((p) => ({ ...p, name: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)]"
              />
              <input
                type="email"
                placeholder="Orders Email"
                value={vendorForm.email}
                onChange={(e) => setVendorForm((p) => ({ ...p, email: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px] text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="h-9 w-full rounded-[4px] bg-[#1D4ED8] text-white text-[13px] font-medium cursor-pointer"
              >
                Add Vendor
              </button>
            </form>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                  <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                    <th className="px-4 py-2">Code</th>
                    <th className="px-4 py-2">Vendor</th>
                    <th className="px-4 py-2">Contact</th>
                    <th className="px-4 py-2 text-right">Lead Days</th>
                  </tr>
                </thead>
                <tbody>
                  {vendors.map((v) => (
                    <tr key={v.id} className="border-b border-[var(--border-hairline)] last:border-b-0 text-[13px]">
                      <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--text-primary)]">
                        {v.code}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                        {v.name}
                      </td>
                      <td className="px-4 py-2.5 text-[12px] text-[var(--text-secondary)]">
                        {v.email || v.contact_person || "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {v.lead_time_days}d
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "serials" && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_1fr] gap-6 items-start">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] font-semibold text-[14px] text-[var(--text-primary)]">
              Subscribed Periodicals &amp; Journals
            </div>
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Title</th>
                  <th className="px-4 py-2">ISSN</th>
                  <th className="px-4 py-2">Frequency</th>
                  <th className="px-4 py-2 text-right">Issues</th>
                </tr>
              </thead>
              <tbody>
                {serials.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => handleSelectSerial(s)}
                    className={`border-b border-[var(--border-hairline)] cursor-pointer text-[13px] ${
                      selectedSerial?.id === s.id ? "bg-[var(--bg-elevated)]" : "hover:bg-[var(--bg-elevated)]/60"
                    }`}
                  >
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{s.title}</td>
                    <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">{s.issn || "—"}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">{s.frequency}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                      {s.received_issues ?? 0}/{s.total_issues ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-4">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {selectedSerial
                ? `Issues — ${selectedSerial.title}`
                : "Select a periodical on the left to manage issues"}
            </h3>

            {selectedSerial && (
              <>
                <form onSubmit={handleAddSerialIssue} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Vol (e.g. 69)"
                    value={issueForm.volume_no}
                    onChange={(e) => setIssueForm((p) => ({ ...p, volume_no: e.target.value }))}
                    className="h-9 w-24 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-2.5 font-mono text-[12px]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Issue # (e.g. No. 12)"
                    value={issueForm.issue_no}
                    onChange={(e) => setIssueForm((p) => ({ ...p, issue_no: e.target.value }))}
                    className="h-9 flex-1 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[12px]"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-[4px] bg-[#1D4ED8] text-white text-[12px] font-medium cursor-pointer"
                  >
                    Log Issue
                  </button>
                </form>

                <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-[4px]">
                  {serialIssues.length === 0 ? (
                    <p className="p-4 text-[12px] text-[var(--text-muted)] text-center">
                      No issues logged yet.
                    </p>
                  ) : (
                    serialIssues.map((iss) => (
                      <div key={iss.id} className="px-3.5 py-2.5 flex items-center justify-between text-[12px]">
                        <div>
                          <span className="font-mono font-medium text-[var(--text-primary)]">
                            {iss.volume_no ? `Vol ${iss.volume_no} · ` : ""}
                            {iss.issue_no}
                          </span>
                          <span className="ml-2 font-mono text-[11px] text-[var(--text-muted)]">
                            {iss.status}
                          </span>
                        </div>
                        {iss.status !== "RECEIVED" && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSerialIssue(iss.id, "RECEIVED").then(() =>
                                handleSelectSerial(selectedSerial)
                              )
                            }
                            className="h-7 px-2.5 rounded-[4px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <TbCheck size={13} />
                            <span>Check In</span>
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </MainLayout>
  );
}

export default Procurement;
