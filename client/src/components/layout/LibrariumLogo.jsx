export default function LibrariumLogo({ size = 24, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left folio */}
      <path
        d="M3 4.5H9.75C11 4.5 12 5.5 12 6.75V18.25C11.2 17.6 10.2 17.25 9.1 17.25H3V4.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      {/* Right folio */}
      <path
        d="M21 4.5H14.25C13 4.5 12 5.5 12 6.75V18.25C12.8 17.6 13.8 17.25 14.9 17.25H21V4.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      {/* Ledger ruling lines */}
      <path
        d="M5.25 8H9.5M5.25 11H9.5M5.25 14H8.25M14.5 8H18.75M14.5 11H18.75M14.5 14H17.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
      {/* Architectural binding pedestal */}
      <path
        d="M2 19.75H10.25L12 21L13.75 19.75H22"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}
