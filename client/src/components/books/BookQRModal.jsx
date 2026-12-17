import QRCode from "react-qr-code";
import { TbX, TbDownload, TbCopy } from "react-icons/tb";
import Swal from "sweetalert2";
import { getPublicBookUrl } from "../../utils/env";

function BookQRModal({ open, book, onClose }) {
  if (!open || !book) return null;

  const qrValue = getPublicBookUrl(book.id);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(qrValue);

      Swal.fire({
        icon: "success",
        title: "Public URL Copied",
        timer: 1200,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error(err);
    }
  };

  const downloadQR = () => {
    const svg = document.getElementById("book-qr");
    if (!svg) return;

    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);

    const image = new Image();

    image.src =
      "data:image/svg+xml;base64," +
      window.btoa(unescape(encodeURIComponent(source)));

    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 500;
      canvas.height = 500;

      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, 500, 500);
      ctx.drawImage(image, 50, 50, 400, 400);

      const safeName = (book.title || "book-qr")
        .replace(/[^a-z0-9-_]+/gi, "-")
        .toLowerCase();

      const link = document.createElement("a");
      link.download = `${safeName}-qr.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
  };

  return (
    <div className="fixed inset-0 bg-black/75 flex justify-center items-center z-50 p-4">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[6px] w-full max-w-[420px] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            Public Catalog QR
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            aria-label="Close modal"
          >
            <TbX size={18} strokeWidth={1.6} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          <div className="text-center">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)] line-clamp-1">
              {book.title}
            </h3>
            <p className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)] mt-1">
              ISBN: {book.isbn || "N/A"}
            </p>
          </div>

          {/* Crisp white QR plate */}
          <div className="mt-5 bg-[#FFFFFF] border border-[var(--border-strong)] rounded-[4px] p-5 flex justify-center">
            <QRCode id="book-qr" value={qrValue} size={220} />
          </div>

          <div className="mt-4 text-center">
            <p className="text-[12px] text-[var(--text-secondary)]">
              Scan to open public catalog holding record
            </p>
            <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] truncate">
              {qrValue}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-6">
            <button
              type="button"
              onClick={copyLink}
              className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <TbCopy size={16} strokeWidth={1.6} />
              <span>Copy URL</span>
            </button>

            <button
              type="button"
              onClick={downloadQR}
              className="h-9 px-3 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <TbDownload size={16} strokeWidth={1.6} />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BookQRModal;
