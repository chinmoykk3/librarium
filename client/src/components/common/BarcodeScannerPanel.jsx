import { useEffect, useRef, useState } from "react";
import {
  TbBarcode,
  TbCamera,
  TbCameraOff,
  TbSearch,
  TbAlertSquare,
} from "react-icons/tb";

function BarcodeScannerPanel({
  onScan,
  loading = false,
  placeholder = "Scan ID card barcode (e.g. ID-00001-01) or enter LIB-2026-00001...",
  label = "ID Card Barcode / Patron Code",
  autoFocus = true,
}) {
  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastDetectedRef = useRef({ value: "", at: 0 });
  const onScanRef = useRef(onScan);

  const [code, setCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed || loading) return;
    onScanRef.current?.(trimmed);
  };

  const startCamera = async () => {
    setCameraError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is unavailable in this browser context. Use a USB barcode scanner or type the card code above."
      );
      return;
    }

    if (typeof window.BarcodeDetector === "undefined") {
      setCameraError(
        "Native camera BarcodeDetector API is unsupported in this browser. USB/Bluetooth keyboard-wedge scanners and manual entry work normally."
      );
      return;
    }

    try {
      const detector = new window.BarcodeDetector({
        formats: ["code_128", "code_39", "ean_13", "ean_8", "qr_code"],
      });

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });

      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });

      const tick = async () => {
        if (!streamRef.current) return;
        const video = videoRef.current;

        if (video && video.readyState >= 2) {
          try {
            const barcodes = await detector.detect(video);
            if (barcodes.length > 0 && barcodes[0]?.rawValue) {
              const detected = String(barcodes[0].rawValue).trim();
              const now = Date.now();
              if (
                detected &&
                (detected !== lastDetectedRef.current.value ||
                  now - lastDetectedRef.current.at > 2000)
              ) {
                lastDetectedRef.current = { value: detected, at: now };
                setCode(detected);
                onScanRef.current?.(detected);
                stopCamera();
                return;
              }
            }
          } catch {
            // Frame decode errors are expected on empty frames
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      stopCamera();
      setCameraError(
        err?.message ||
          "Unable to open camera stream. Check browser camera permissions."
      );
    }
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="id-card-scanner-input"
            className="text-[12px] font-medium text-[var(--text-secondary)]"
          >
            {label}
          </label>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            USB Wedge / Camera Ready
          </span>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <TbBarcode
              size={18}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              ref={inputRef}
              id="id-card-scanner-input"
              type="text"
              autoFocus={autoFocus}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={placeholder}
              className="h-10 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !code.trim()}
            className="h-10 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer shrink-0"
          >
            <TbSearch size={16} strokeWidth={1.6} />
            <span>{loading ? "Scanning..." : "Verify Card"}</span>
          </button>

          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className={`h-10 px-3.5 rounded-[4px] border text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              cameraActive
                ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#450A0A]/40 dark:text-[#F87171]"
                : "border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]"
            }`}
          >
            {cameraActive ? (
              <>
                <TbCameraOff size={16} strokeWidth={1.6} />
                <span>Stop Camera</span>
              </>
            ) : (
              <>
                <TbCamera size={16} strokeWidth={1.6} />
                <span>Camera Scan</span>
              </>
            )}
          </button>
        </div>
      </form>

      {cameraError && (
        <div className="flex items-start gap-2 rounded-[4px] border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 px-3 py-2 text-[12px] text-[#B45309] dark:text-[#FBBF24]">
          <TbAlertSquare size={16} strokeWidth={1.6} className="shrink-0 mt-0.5" />
          <span>{cameraError}</span>
        </div>
      )}

      {cameraActive && (
        <div className="relative rounded-[6px] border border-[var(--border-strong)] bg-[#0B0F14] overflow-hidden max-w-md">
          <video
            ref={videoRef}
            muted
            playsInline
            className="w-full h-56 object-cover"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="w-full h-24 border-2 border-[#2563EB] rounded-[4px] bg-[#2563EB]/5 flex items-end justify-center pb-1.5">
              <span className="px-2 py-0.5 rounded-[2px] bg-[#0B0F14]/85 font-mono text-[10px] uppercase tracking-[0.06em] text-[#F1F5F9]">
                Align Code-128 Barcode or QR Inside Frame
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BarcodeScannerPanel;
