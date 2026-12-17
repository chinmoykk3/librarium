function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-8 py-3 print:hidden">
      <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
        <span>
          Librarium — Institutional Library Operations &amp; Circulation Ledger
        </span>
        <span className="font-mono tabular-nums">
          &copy; {year} Librarium Archive System
        </span>
      </div>
    </footer>
  );
}

export default Footer;
