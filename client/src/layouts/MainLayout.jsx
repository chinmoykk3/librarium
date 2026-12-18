import { useEffect, useState } from "react";
import { TbBellRinging, TbAlertSquare, TbX } from "react-icons/tb";

import Sidebar from "../components/layout/Sidebar";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import { getAnnouncements } from "../services/settingsService";

function getAnnouncementStyles(severity) {
  const level = String(severity || "INFO").toUpperCase();
  if (level === "URGENT" || level === "ERROR" || level === "CRITICAL") {
    return {
      box: "border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 text-[#B91C1C] dark:text-[#F87171]",
      icon: TbAlertSquare,
    };
  }
  if (level === "WARNING" || level === "WARN") {
    return {
      box: "border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 text-[#B45309] dark:text-[#FBBF24]",
      icon: TbAlertSquare,
    };
  }
  return {
    box: "border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#172554]/40 text-[#1D4ED8] dark:text-[#93C5FD]",
    icon: TbBellRinging,
  };
}

function MainLayout({ children }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);

  useEffect(() => {
    let active = true;

    const loadAnnouncements = async () => {
      try {
        const rows = await getAnnouncements();
        if (active && Array.isArray(rows)) {
          setAnnouncements(rows);
        }
      } catch {
        // Announcements are optional; fail silently if unavailable
      }
    };

    loadAnnouncements();
    return () => {
      active = false;
    };
  }, []);

  const visibleAnnouncements = announcements.filter(
    (item) => !dismissedIds.includes(item.id)
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar onMenuClick={() => setMobileNavOpen(true)} />

        {visibleAnnouncements.length > 0 && (
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-4 space-y-2 print:hidden">
            {visibleAnnouncements.map((item) => {
              const style = getAnnouncementStyles(item.severity || item.type);
              const Icon = style.icon;
              return (
                <div
                  key={item.id}
                  role="status"
                  className={`rounded-[4px] border px-3.5 py-2.5 flex items-start justify-between gap-3 text-[13px] ${style.box}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon
                      size={16}
                      strokeWidth={1.6}
                      className="mt-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      {item.title && (
                        <span className="font-semibold mr-2">{item.title}:</span>
                      )}
                      <span>{item.message || item.body}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedIds((prev) => [...prev, item.id])
                    }
                    aria-label="Dismiss announcement"
                    className="p-0.5 rounded-[2px] opacity-80 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                  >
                    <TbX size={15} strokeWidth={1.6} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6">
          {children}
        </main>

        <Footer />
      </div>
    </div>
  );
}

export default MainLayout;
