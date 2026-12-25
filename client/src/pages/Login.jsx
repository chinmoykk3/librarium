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
    <div className="min-h-screen flex items-center justify-center text-[var(--text-primary)] p-4 sm:p-8">
      <div className="w-full max-w-[1060px] rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-editorial)] overflow-hidden grid lg:grid-cols-2">
        {/* Editorial Bento Left Panel */}
        <div
          className="bg-[#F2F0E8] dark:bg-[#0E131B] border-b lg:border-b-0 lg:border-r border-[var(--border-hairline)] p-8 sm:p-12 flex flex-col justify-between"
          style={{
            backgroundImage:
              "radial-gradient(rgb(23 25 24 / 0.08) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          <div>
            <div className="inline-flex items-center gap-3">
              <div className="w-10 h-10 rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-center">
                <LibrariumLogo
                  size={24}
                  className="text-[#168344] dark:text-[#4BA774]"
                />
              </div>
              <span className="font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Archive Ledger · 2026
              </span>
            </div>

            <h1 className="font-head text-[clamp(2rem,4vw,2.75rem)] leading-[1.08] font-bold tracking-[-0.03em] text-[var(--text-primary)] mt-6">
              Librarium
            </h1>

            <p className="text-[14px] leading-relaxed text-[var(--text-secondary)] mt-2.5 max-w-sm">
              Editorial Library Operations, Acquisitions &amp; Circulation Ledger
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
