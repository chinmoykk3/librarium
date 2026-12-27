import Swal from "sweetalert2";
import {
  TbCheck,
  TbReceipt,
  TbBan,
  TbFileTypePdf,
  TbCreditCard,
} from "react-icons/tb";

const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

function FineStatusBadge({ status, isPaid }) {
  const normalized = String(status || (isPaid ? "PAID" : "PENDING")).toUpperCase();

  if (normalized === "PAID") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] dark:border-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#34D399] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#15803D] dark:bg-[#34D399]" />
        Paid
      </span>
    );
  }

  if (normalized === "WAIVED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
        <span className="h-1.5 w-1.5 rounded-[1px] bg-[#475569] dark:bg-[#94A3B8]" />
        Waived
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] dark:border-[#78350F] dark:bg-[#451A03]/40 dark:text-[#FBBF24] px-2 py-0.5 text-[11px] font-medium tracking-[0.03em]">
      <span className="h-1.5 w-1.5 rounded-[1px] bg-[#B45309] dark:bg-[#FBBF24]" />
      {normalized === "PARTIAL" ? "Partial" : "Pending"}
    </span>
  );
}

function FineTable({
  fines,
  onPay,
  onPayOnline,
  onWaive,
  onDownloadReceipt,
  paymentMap = {},
}) {
  const handleOnlineClick = async (fine) => {
    const dueAmount =
      fine.balance !== undefined ? fine.balance : Number(fine.fine || 0);

    const result = await Swal.fire({
      title: "Select Payment Gateway",
      text: `Create online checkout order for ${formatINR(dueAmount)}`,
      input: "select",
      inputOptions: {
        RAZORPAY: "Razorpay / UPI",
        STRIPE: "Stripe Card Checkout",
      },
      inputValue: "RAZORPAY",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Create Order",
      confirmButtonColor: "#1D4ED8",
      cancelButtonColor: "#475569",
    });

    if (result.isConfirmed && onPayOnline) {
      onPayOnline(fine, result.value || "RAZORPAY");
    }
  };
  const handlePayClick = async (fine) => {
    const dueAmount =
      fine.balance !== undefined ? fine.balance : Number(fine.fine || 0);

    const result = await Swal.fire({
      title: "Record Fine Payment",
      text: `Confirm payment of ${formatINR(dueAmount)} from ${fine.full_name}`,
      input: "select",
      inputOptions: {
        CASH: "CASH",
        UPI: "UPI",
        CARD: "CARD",
        BANK_TRANSFER: "BANK TRANSFER",
      },
      inputValue: "CASH",
      inputLabel: "Payment Method",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Record Payment",
      confirmButtonColor: "#1D4ED8",
      cancelButtonColor: "#475569",
    });

    if (result.isConfirmed) {
      onPay(fine, result.value || "CASH");
    }
  };

  const handleWaiveClick = async (fine) => {
    const result = await Swal.fire({
      title: "Waive Fine Assessment",
      text: `Waive ${formatINR(fine.balance ?? fine.fine)} for ${fine.full_name}?`,
      input: "text",
      inputLabel: "Mandatory Waiver Reason",
      inputPlaceholder: "e.g. Verified institutional holiday or library error",
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return "A waiver reason is required for the audit log.";
        }
        return undefined;
      },
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Confirm Waiver",
      confirmButtonColor: "#1D4ED8",
      cancelButtonColor: "#475569",
    });

    if (result.isConfirmed && onWaive) {
      onWaive(fine, result.value.trim());
    }
  };

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[20px] shadow-[var(--shadow-editorial)] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
          <tr className="h-11 font-mono text-[11px] uppercase tracking-[0.1em] font-medium text-[var(--text-secondary)]">
            <th className="px-4 py-2.5">Book Title &amp; Type</th>
            <th className="px-4 py-2.5">Member</th>
            <th className="px-4 py-2.5 text-center">Late Days</th>
            <th className="px-4 py-2.5 text-right">Assessed</th>
            <th className="px-4 py-2.5 text-right">Balance</th>
            <th className="px-4 py-2.5 text-center">Status</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        </thead>

        <tbody>
          {fines.length === 0 ? (
            <tr>
              <td
                colSpan="7"
                className="text-center py-12 px-4 text-[14px] text-[var(--text-muted)]"
              >
                No fine assessments found. Settled receipts and overdue penalties will appear here.
              </td>
            </tr>
          ) : (
            fines.map((fine) => {
              const statusUpper = String(
                fine.status || (fine.fine_paid ? "PAID" : "PENDING")
              ).toUpperCase();
              const isSettled =
                statusUpper === "PAID" ||
                statusUpper === "WAIVED" ||
                Boolean(fine.fine_paid);
              const paymentInfo = paymentMap[fine.id];
              const paymentId =
                paymentInfo?.paymentId ||
                fine.payment_id ||
                fine.latest_payment_id;
              const receiptNo =
                paymentInfo?.receiptNo || fine.receipt_no || paymentId;

              return (
                <tr
                  key={fine.id}
                  className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-elevated)]/70 transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      {fine.title || `Fine #${fine.id}`}
                    </div>
                    {fine.fine_type && (
                      <div className="font-mono text-[11px] text-[var(--text-muted)] mt-0.5">
                        {fine.fine_type}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
                    {fine.full_name}
                  </td>

                  <td className="px-4 py-3 text-center font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {fine.late_days ?? 0}
                  </td>

                  <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums font-semibold text-[var(--text-primary)]">
                    {formatINR(fine.fine)}
                  </td>

                  <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                    {formatINR(fine.balance ?? (isSettled ? 0 : fine.fine))}
                  </td>

                  <td className="px-4 py-3 text-center">
                    <FineStatusBadge
                      status={fine.status}
                      isPaid={fine.fine_paid}
                    />
                  </td>

                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {!isSettled && (
                        <>
                          {onPay && (
                            <button
                              type="button"
                              onClick={() => handlePayClick(fine)}
                              className="h-8 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <TbReceipt size={15} strokeWidth={1.6} />
                              <span>Record Payment</span>
                            </button>
                          )}

                          {onPayOnline && (
                            <button
                              type="button"
                              onClick={() => handleOnlineClick(fine)}
                              className="h-8 px-2.5 rounded-[4px] border border-[#1D4ED8]/40 dark:border-[#2563EB]/50 bg-[#1D4ED8]/10 hover:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-[#60A5FA] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <TbCreditCard size={14} strokeWidth={1.6} />
                              <span>Pay Online</span>
                            </button>
                          )}

                          {onWaive && (
                            <button
                              type="button"
                              onClick={() => handleWaiveClick(fine)}
                              className="h-8 px-2.5 rounded-[4px] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] bg-transparent hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="Waive fine"
                            >
                              <TbBan size={14} strokeWidth={1.6} />
                              <span>Waive</span>
                            </button>
                          )}
                        </>
                      )}

                      {paymentId && onDownloadReceipt && (
                        <button
                          type="button"
                          onClick={() =>
                            onDownloadReceipt(paymentId, receiptNo)
                          }
                          className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="Download official payment receipt PDF"
                        >
                          <TbFileTypePdf
                            size={15}
                            strokeWidth={1.6}
                            className="text-[#B91C1C] dark:text-[#F87171]"
                          />
                          <span>Receipt PDF</span>
                        </button>
                      )}

                      {isSettled && !paymentId && (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-muted)]">
                          <TbCheck
                            size={15}
                            strokeWidth={1.6}
                            className="text-[#15803D] dark:text-[#34D399]"
                          />
                          <span>
                            {statusUpper === "WAIVED" ? "Waived" : "Settled"}
                          </span>
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default FineTable;
