import {
  TbBook2,
  TbUsers,
  TbArrowsExchange,
  TbReportAnalytics,
} from "react-icons/tb";

import LibrariumLogo from "../components/layout/LibrariumLogo";
import LoginForm from "../components/forms/LoginForm";

const capabilities = [
  {
    code: "01",
    title: "Catalog & Inventory Control",
    detail: "ISBN indexing, holdings ledger, and QR shelf tags",
    icon: TbBook2,
  },
  {
    code: "02",
    title: "Patron Registry",
    detail: "Academic tiers, member status, and enrollment records",
    icon: TbUsers,
  },
  {
    code: "03",
    title: "Circulation & Fine Ledger",
    detail: "Issue windows, return reconciliation, and penalty tracking",
    icon: TbArrowsExchange,
  },
  {
    code: "04",
    title: "Audit Reporting",
    detail: "Exportable Excel, PDF, and print-ready archive statements",
    icon: TbReportAnalytics,
  },
];

function Login() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-4 sm:p-6">
      <div className="w-full max-w-[1040px] rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden grid lg:grid-cols-2">
        {/* Matte Archival Panel */}
        <div
          className="bg-[#F1F5F9] dark:bg-[#0E131B] border-b lg:border-b-0 lg:border-r border-[var(--border-hairline)] p-8 sm:p-12 flex flex-col justify-between"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(148, 163, 184, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.06) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        >
          <div>
            <div className="inline-flex items-center gap-3">
              <div className="w-10 h-10 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-center">
                <LibrariumLogo
                  size={24}
                  className="text-[#1D4ED8] dark:text-[#2563EB]"
                />
              </div>
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Archive System
              </span>
            </div>

            <h1 className="font-serif text-[32px] leading-[1.2] font-semibold tracking-tight text-[var(--text-primary)] mt-6">
              Librarium
            </h1>

            <p className="text-[14px] leading-relaxed text-[var(--text-secondary)] mt-2 max-w-sm">
              Institutional Library Operations &amp; Circulation Ledger
            </p>
          </div>

          <div className="mt-10 border-t border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
            {capabilities.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.code}
                  className="py-3.5 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Icon
                      size={18}
                      strokeWidth={1.6}
                      className="text-[var(--text-secondary)] mt-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] pt-0.5 shrink-0">
                    {item.code}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Credential Panel */}
        <div className="bg-[var(--bg-surface)] flex items-center justify-center p-8 sm:p-12">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}

export default Login;
