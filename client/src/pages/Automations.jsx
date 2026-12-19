import { useEffect, useState } from "react";
import {
  TbClockPlay,
  TbPlayerPlay,
  TbBell,
  TbAlertSquare,
  TbHourglass,
  TbDeviceFloppy,
} from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import {
  getAutomationStatus,
  runAutomationJob,
  getNotificationTemplates,
  updateNotificationTemplate,
} from "../services/phase2Service";

function Automations() {
  const [status, setStatus] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [runningJob, setRunningJob] = useState("");
  const [editingTpl, setEditingTpl] = useState(null);
  const [savingTpl, setSavingTpl] = useState(false);

  const loadAll = async () => {
    try {
      const [st, tpls] = await Promise.all([
        getAutomationStatus().catch(() => null),
        getNotificationTemplates().catch(() => []),
      ]);
      setStatus(st);
      setTemplates(Array.isArray(tpls) ? tpls : []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const [st, tpls] = await Promise.all([
          getAutomationStatus().catch(() => null),
          getNotificationTemplates().catch(() => []),
        ]);
        if (!active) return;
        setStatus(st);
        setTemplates(Array.isArray(tpls) ? tpls : []);
      } catch (err) {
        console.error(err);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  const handleRunJob = async (jobName) => {
    try {
      setRunningJob(jobName);
      const res = await runAutomationJob(jobName);
      const count = res?.dispatched ?? res?.expired_holds ?? 0;
      toast.success(`Job "${jobName}" completed (${count} processed)`);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to execute ${jobName}`));
    } finally {
      setRunningJob("");
    }
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    if (!editingTpl) return;
    try {
      setSavingTpl(true);
      await updateNotificationTemplate(editingTpl.id, {
        name: editingTpl.name,
        subject_tpl: editingTpl.subject_tpl,
        body_tpl: editingTpl.body_tpl,
        is_active: Boolean(editingTpl.is_active),
      });
      toast.success("Notification template updated");
      setEditingTpl(null);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to update template"));
    } finally {
      setSavingTpl(false);
    }
  };

  const jobs = [
    {
      name: "due-reminders",
      title: "Due-Date Reminders (T-3 / T-1 / T+0)",
      description:
        "Dispatches templated reminders for loans due today, tomorrow, or in 3 days while honoring patron opt-outs.",
      pending: status?.pending_counts?.due_reminders ?? 0,
      icon: TbBell,
    },
    {
      name: "overdue-escalations",
      title: "Overdue Escalation Notices",
      description:
        "Generates escalating overdue notifications with live estimated fines and prevents duplicate same-day alerts.",
      pending: status?.pending_counts?.overdue_escalations ?? 0,
      icon: TbAlertSquare,
    },
    {
      name: "hold-expiry-sweep",
      title: "Hold Expiry & Queue Promotion",
      description:
        "Expires unclaimed READY holds past their 48h pickup deadline and promotes the next queued patron automatically.",
      pending: status?.pending_counts?.expired_holds ?? 0,
      icon: TbHourglass,
    },
  ];

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Automation &amp; Notification Engine
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Scheduled reminder jobs, hold-queue sweeps, execution audit logs, and message templates
          </p>
        </div>

        <div className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[12px] text-[var(--text-secondary)]">
          Queue Mode:{" "}
          <span className="font-semibold text-[var(--text-primary)]">
            {status?.queue_mode || "IN_PROCESS"}
          </span>
        </div>
      </div>

      {/* Job Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        {jobs.map((job) => {
          const Icon = job.icon;
          const isRunning = runningJob === job.name;
          return (
            <div
              key={job.name}
              className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon
                      size={18}
                      strokeWidth={1.6}
                      className="text-[#1D4ED8] dark:text-[#60A5FA]"
                    />
                    <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                      {job.title}
                    </h2>
                  </div>
                  <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                    {job.pending} pending
                  </span>
                </div>
                <p className="text-[12px] text-[var(--text-secondary)] mt-2 leading-relaxed">
                  {job.description}
                </p>
              </div>

              <button
                type="button"
                disabled={Boolean(runningJob)}
                onClick={() => handleRunJob(job.name)}
                className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <TbPlayerPlay size={15} strokeWidth={1.6} />
                <span>{isRunning ? "Running Job..." : "Run Now"}</span>
              </button>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Recent Job Executions */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center gap-2">
            <TbClockPlay size={18} strokeWidth={1.6} className="text-[var(--text-secondary)]" />
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Scheduled Job Execution Log
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-9 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2">Job</th>
                  <th className="px-4 py-2">Mode</th>
                  <th className="px-4 py-2 text-right">Processed</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Started</th>
                </tr>
              </thead>
              <tbody>
                {!status?.recent_runs?.length ? (
                  <tr>
                    <td
                      colSpan="5"
                      className="py-10 text-center text-[13px] text-[var(--text-muted)]"
                    >
                      No automation runs logged yet.
                    </td>
                  </tr>
                ) : (
                  status.recent_runs.map((run) => (
                    <tr
                      key={run.id}
                      className="border-b border-[var(--border-hairline)] last:border-b-0 text-[12px]"
                    >
                      <td className="px-4 py-2.5 font-mono font-medium text-[var(--text-primary)]">
                        {run.job_name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                        {run.queue_mode}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {run.processed_count ?? 0}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-medium ${
                            run.status === "SUCCEEDED"
                              ? "border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 text-[#15803D] dark:text-[#34D399]"
                              : run.status === "FAILED"
                              ? "border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 text-[#B91C1C] dark:text-[#F87171]"
                              : "border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 text-[#B45309] dark:text-[#FBBF24]"
                          }`}
                        >
                          {run.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                        {run.started_at
                          ? String(run.started_at).replace("T", " ").slice(0, 19)
                          : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notification Templates */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Notification Templates ({templates.length})
            </h2>
          </div>

          {editingTpl ? (
            <form onSubmit={handleSaveTemplate} className="p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[12px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                  {editingTpl.code}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingTpl(null)}
                  className="text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                  Subject Template
                </label>
                <input
                  type="text"
                  value={editingTpl.subject_tpl}
                  onChange={(e) =>
                    setEditingTpl((prev) => ({
                      ...prev,
                      subject_tpl: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[12px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                  Body Template
                </label>
                <textarea
                  rows={3}
                  value={editingTpl.body_tpl}
                  onChange={(e) =>
                    setEditingTpl((prev) => ({
                      ...prev,
                      body_tpl: e.target.value,
                    }))
                  }
                  className="w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] p-3 font-mono text-[12px] text-[var(--text-primary)] outline-none focus:border-[#2563EB]"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingTpl.is_active)}
                  onChange={(e) =>
                    setEditingTpl((prev) => ({
                      ...prev,
                      is_active: e.target.checked,
                    }))
                  }
                />
                <span>Template Active</span>
              </label>

              <div className="pt-2 border-t border-[var(--border-hairline)] flex justify-end">
                <button
                  type="submit"
                  disabled={savingTpl}
                  className="h-9 px-4 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <TbDeviceFloppy size={15} strokeWidth={1.6} />
                  <span>{savingTpl ? "Saving..." : "Save Template"}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-[var(--bg-elevated)]/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                        {tpl.code}
                      </span>
                      <span className="text-[13px] font-medium text-[var(--text-primary)]">
                        {tpl.name}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[var(--text-muted)] mt-1 truncate">
                      {tpl.subject_tpl}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingTpl({ ...tpl })}
                    className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}

export default Automations;
