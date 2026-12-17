import { useNavigate } from "react-router-dom";
import {
  TbArrowRight,
  TbArrowsExchange,
  TbBook2,
  TbUsers,
} from "react-icons/tb";

function QuickActions() {
  const navigate = useNavigate();

  const actions = [
    {
      title: "Register New Book",
      description: "Create a catalog holding record",
      icon: TbBook2,
      path: "/add-book",
    },
    {
      title: "Enroll Member",
      description: "Register a new library patron",
      icon: TbUsers,
      path: "/add-member",
    },
    {
      title: "Issue Circulation",
      description: "Record a volume loan transaction",
      icon: TbArrowsExchange,
      path: "/issue-book",
    },
  ];

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 flex flex-col">
      <div className="pb-4 mb-4 border-b border-[var(--border-hairline)]">
        <h2 className="text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          Quick Actions
        </h2>
        <p className="text-[12px] leading-[16px] text-[var(--text-secondary)] mt-0.5">
          Direct operational workflows
        </p>
      </div>

      <div className="space-y-2.5">
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <button
              key={action.title}
              type="button"
              onClick={() => navigate(action.path)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-[4px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-[var(--text-secondary)] group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors">
                  <Icon size={16} strokeWidth={1.6} />
                </div>

                <div className="min-w-0">
                  <div className="text-[14px] leading-[20px] font-medium text-[var(--text-primary)] truncate">
                    {action.title}
                  </div>
                  <div className="text-[12px] leading-[16px] text-[var(--text-secondary)] truncate">
                    {action.description}
                  </div>
                </div>
              </div>

              <TbArrowRight
                size={16}
                strokeWidth={1.6}
                className="text-[var(--text-muted)] group-hover:text-[var(--text-primary)] shrink-0 transition-colors"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default QuickActions;
