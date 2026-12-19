import { useMemo } from "react";
import { encodeCode128B } from "../../utils/code128";

function BarcodeSvg({
  value = "",
  height = 44,
  showText = true,
  className = "",
}) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);

  if (!encoded) {
    return null;
  }

  const quietModules = 10;
  const viewBoxWidth = encoded.totalModules + quietModules * 2;

  return (
    <div
      className={`bg-white border border-[#CBD5E1] rounded-[4px] px-3 py-2 flex flex-col items-center justify-center ${className}`}
    >
      <svg
        viewBox={`0 0 ${viewBoxWidth} ${height}`}
        className="w-full max-w-[260px] h-11"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Code-128 barcode for ${encoded.text}`}
      >
        <rect x="0" y="0" width={viewBoxWidth} height={height} fill="#FFFFFF" />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={`${bar.x}-${idx}`}
            x={quietModules + bar.x}
            y={0}
            width={bar.width}
            height={height}
            fill="#0F172A"
          />
        ))}
      </svg>

      {showText && (
        <span className="mt-1 font-mono text-[11px] font-semibold tracking-[0.08em] text-[#0F172A] tabular-nums">
          {encoded.text}
        </span>
      )}
    </div>
  );
}

export default BarcodeSvg;
