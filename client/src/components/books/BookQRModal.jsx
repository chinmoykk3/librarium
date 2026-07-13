import QRCode from "react-qr-code";
import { X, Download, Copy } from "lucide-react";
import Swal from "sweetalert2";

function BookQRModal({ open, book, onClose }) {
  if (!open || !book) return null;

  const qrValue = `http://localhost:5173/book/${book.id}`;

  const copyLink = async () => {
    await navigator.clipboard.writeText(qrValue);

    Swal.fire({
      icon: "success",
      title: "Link Copied",
      timer: 1200,
      showConfirmButton: false,
    });
  };

  const downloadQR = () => {
    const svg = document.getElementById("book-qr");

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

      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 500, 500);

      ctx.drawImage(image, 50, 50, 400, 400);

      const link = document.createElement("a");

      link.download = `${book.title}.png`;
      link.href = canvas.toDataURL();

      link.click();
    };
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center z-50">
      <div className="bg-[#111827] rounded-3xl p-8 w-[420px] relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-gray-400 hover:text-white"
        >
          <X />
        </button>

        <h1 className="text-3xl text-center font-bold text-white">
          Book QR Code
        </h1>

        <p className="text-gray-400 text-center mt-2">{book.title}</p>

        <div className="bg-white rounded-2xl p-5 mt-8 flex justify-center">
          <QRCode id="book-qr" value={qrValue} size={250} />
        </div>

        <div className="mt-6 text-center text-gray-400 text-sm">
          Scan to view book details
        </div>

        <div className="flex gap-3 mt-8">
          <button
            onClick={copyLink}
            className="flex-1 bg-cyan-600 hover:bg-cyan-700 rounded-xl py-3 text-white flex justify-center gap-2"
          >
            <Copy size={18} />
            Copy Link
          </button>

          <button
            onClick={downloadQR}
            className="flex-1 bg-green-600 hover:bg-green-700 rounded-xl py-3 text-white flex justify-center gap-2"
          >
            <Download size={18} />
            Download
          </button>
        </div>
      </div>
    </div>
  );
}

export default BookQRModal;
