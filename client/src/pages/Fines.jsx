import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { TbSearch } from "react-icons/tb";

import MainLayout from "../layouts/MainLayout";
import FineStats from "../components/fines/FineStats";
import FineTable from "../components/fines/FineTable";

import { extractErrorMessage } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { getStoredUser, isAdminUser } from "../utils/roles";
import {
  getFines,
  getV1Fines,
  recordFinePayment,
  waiveFine,
  downloadPaymentReceiptPdf,
  createOnlineOrder,
  completeTestOnlineOrder,
} from "../services/fineService";

function normalizeFine(item) {
  const assessed =
    item.assessed_paise !== undefined
      ? Number(item.assessed_paise) / 100
      : Number(item.fine || 0);
  const paid =
    item.paid_paise !== undefined
      ? Number(item.paid_paise) / 100
      : item.fine_paid
      ? assessed
      : 0;
  const waived =
    item.waived_paise !== undefined
      ? Number(item.waived_paise) / 100
      : String(item.status || "").toUpperCase() === "WAIVED"
      ? assessed
      : 0;
  const balance = Math.max(0, assessed - paid - waived);
  const statusUpper = String(
    item.status || (item.fine_paid ? "PAID" : "PENDING")
  ).toUpperCase();
  const isSettled =
    statusUpper === "PAID" ||
    statusUpper === "WAIVED" ||
    Boolean(item.fine_paid) ||
    (assessed > 0 && balance <= 0);

  return {
    ...item,
    fine: assessed,
    paid_amount: paid,
    waived_amount: waived,
    balance,
    status: statusUpper,
    fine_paid: isSettled,
  };
}

function Fines() {
  const auth = useAuth();
  const isAdmin = isAdminUser(getStoredUser(auth?.user));
  const [fines, setFines] = useState([]);
  const [search, setSearch] = useState("");
  const [paymentMap, setPaymentMap] = useState({});

  const loadFines = async () => {
    try {
      const data = await getV1Fines();
      const rows = Array.isArray(data) ? data : data?.items ?? [];
      setFines(rows.map(normalizeFine));
    } catch {
      try {
        const legacy = await getFines();
        const rows = Array.isArray(legacy) ? legacy : [];
        setFines(rows.map(normalizeFine));
      } catch (err) {
        console.error(err);
      }
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchFines = async () => {
      try {
        let rows = [];
        try {
          const data = await getV1Fines();
          rows = Array.isArray(data) ? data : data?.items ?? [];
        } catch {
          const legacy = await getFines();
          rows = Array.isArray(legacy) ? legacy : [];
        }

        if (!ignore) {
          setFines(rows.map(normalizeFine));
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchFines();

    return () => {
      ignore = true;
    };
  }, []);

  const handlePay = async (fine, method = "CASH") => {
    try {
      const result = await recordFinePayment({
        fine_ids: [fine.id],
        method,
      });

      const paymentObj = result?.payment || result;
      const paymentId = paymentObj?.id || result?.payment_id;
      const receiptNo = paymentObj?.receipt_no || result?.receipt_no;

      if (paymentId) {
        setPaymentMap((prev) => ({
          ...prev,
          [fine.id]: { paymentId, receiptNo },
        }));
      }

      const swalResult = await Swal.fire({
        icon: "success",
        title: "Payment Recorded",
        text: receiptNo
          ? `Receipt ${receiptNo} issued via ${method}.`
          : `Payment recorded via ${method}.`,
        showCancelButton: Boolean(paymentId),
        confirmButtonText: paymentId ? "Download Receipt PDF" : "OK",
        cancelButtonText: "Close",
        confirmButtonColor: "#1D4ED8",
      });

      if (swalResult.isConfirmed && paymentId) {
        await downloadPaymentReceiptPdf(paymentId, receiptNo);
      }

      loadFines();
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "Unable to Record Payment",
        text: extractErrorMessage(err, "Payment request failed."),
      });
    }
  };

  const handleWaive = async (fine, reason) => {
    try {
      await waiveFine(fine.id, reason);

      await Swal.fire({
        icon: "success",
        title: "Fine Waived",
        timer: 1500,
        showConfirmButton: false,
      });

      loadFines();
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "Waiver Rejected",
        text: extractErrorMessage(
          err,
          "Unable to waive fine (check role approval limit)."
        ),
      });
    }
  };

  const handleDownloadReceipt = async (paymentId, receiptNo) => {
    try {
      await downloadPaymentReceiptPdf(paymentId, receiptNo);
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Receipt Unavailable",
        text: extractErrorMessage(err, "Unable to download receipt PDF."),
      });
    }
  };

  const handlePayOnline = async (fine, provider = "RAZORPAY") => {
    try {
      const order = await createOnlineOrder({
        fine_ids: [fine.id],
        provider,
      });

      const confirm = await Swal.fire({
        title: `${provider} Online Checkout`,
        html: `<div style="text-align:left;font-family:monospace;font-size:12px;">
          <p><strong>Order ID:</strong> ${order.order_id}</p>
          <p><strong>Amount:</strong> Rs. ${(Number(order.amount_paise || 0) / 100).toFixed(2)}</p>
          <p><strong>Receipt Ref:</strong> ${order.receipt_no}</p>
          <p style="margin-top:8px;">Confirm simulated gateway settlement via signed webhook ledger flow?</p>
        </div>`,
        icon: "info",
        showCancelButton: true,
        confirmButtonText: "Complete Payment",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#1D4ED8",
      });

      if (!confirm.isConfirmed) return;

      const settled = await completeTestOnlineOrder(order.order_id);
      const paymentId = settled?.payment?.id || order.payment_id;
      const receiptNo = settled?.payment?.receipt_no || order.receipt_no;

      if (paymentId) {
        setPaymentMap((prev) => ({
          ...prev,
          [fine.id]: { paymentId, receiptNo },
        }));
      }

      const afterRes = await Swal.fire({
        icon: "success",
        title: "Online Payment Confirmed",
        text: `Receipt ${receiptNo} settled via ${provider}.`,
        showCancelButton: Boolean(paymentId),
        confirmButtonText: paymentId ? "Download Receipt PDF" : "OK",
        cancelButtonText: "Close",
        confirmButtonColor: "#1D4ED8",
      });

      if (afterRes.isConfirmed && paymentId) {
        await downloadPaymentReceiptPdf(paymentId, receiptNo);
      }

      loadFines();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Online Checkout Failed",
        text: extractErrorMessage(err, "Unable to initiate online fine payment."),
      });
    }
  };

  const filteredFines = fines.filter((fine) => {
    const keyword = search.toLowerCase();

    return (
      (fine.title || "").toLowerCase().includes(keyword) ||
      (fine.full_name || "").toLowerCase().includes(keyword) ||
      (fine.fine_type || "").toLowerCase().includes(keyword)
    );
  });

  return (
    <MainLayout>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="block font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Settlement Ledger
          </span>
          <h1 className="font-head text-[clamp(1.6rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-[var(--text-primary)] mt-1">
            Fine Ledger
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Overdue penalty assessments, waivers, payments, and official PDF receipts
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <TbSearch
            size={16}
            strokeWidth={1.6}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by book, member, or type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      <FineStats fines={filteredFines} />

      <FineTable
        fines={filteredFines}
        onPay={isAdmin ? handlePay : null}
        onPayOnline={handlePayOnline}
        onWaive={isAdmin ? handleWaive : null}
        onDownloadReceipt={handleDownloadReceipt}
        paymentMap={paymentMap}
      />
    </MainLayout>
  );
}

export default Fines;
