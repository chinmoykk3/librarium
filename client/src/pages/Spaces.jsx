import { useEffect, useState } from "react";
import { TbArmchair, TbDevices, TbCheck, TbX, TbPlus } from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import { getV1Members, getMembers, getMyMemberProfile } from "../services/memberService";
import { useAuth } from "../context/AuthContext";
import { getStoredUser, isAdminUser } from "../utils/roles";
import {
  getSpaces,
  getSpaceBookings,
  createSpaceBooking,
  updateSpaceBookingStatus,
  getEquipment,
  getEquipmentLoans,
  issueEquipment,
  returnEquipment,
} from "../services/phase3Service";

function Spaces() {
  const auth = useAuth();
  const isAdmin = isAdminUser(getStoredUser(auth?.user));
  const [tab, setTab] = useState("spaces");
  const [spaces, setSpaces] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [loans, setLoans] = useState([]);
  const [members, setMembers] = useState([]);

  const [bookingForm, setBookingForm] = useState({
    space_id: "",
    member_id: "",
    booking_date: new Date().toISOString().slice(0, 10),
    start_time: "10:00",
    end_time: "12:00",
    purpose: "",
  });

  const [equipForm, setEquipForm] = useState({
    equipment_id: "",
    member_id: "",
    hours: "24",
  });

  const reloadAll = async () => {
    const [sp, bk, eq, ln] = await Promise.all([
      getSpaces().catch(() => []),
      getSpaceBookings().catch(() => []),
      getEquipment().catch(() => []),
      getEquipmentLoans().catch(() => []),
    ]);
    setSpaces(Array.isArray(sp) ? sp : []);
    setBookings(Array.isArray(bk) ? bk : []);
    setEquipment(Array.isArray(eq) ? eq : []);
    setLoans(Array.isArray(ln) ? ln : []);
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [sp, bk, eq, ln, mem] = await Promise.all([
          getSpaces().catch(() => []),
          getSpaceBookings().catch(() => []),
          getEquipment().catch(() => []),
          isAdmin ? getEquipmentLoans().catch(() => []) : Promise.resolve([]),
          isAdmin
            ? getV1Members({ limit: 100 }).catch(async () => {
                const legacy = await getMembers();
                return legacy.data?.data ?? legacy.data ?? [];
              })
            : getMyMemberProfile()
                .then((me) => (me ? [me] : []))
                .catch(() => []),
        ]);
        if (!active) return;
        const spList = Array.isArray(sp) ? sp : [];
        const eqList = Array.isArray(eq) ? eq : [];
        const memList = Array.isArray(mem) ? mem : mem?.items ?? [];
        setSpaces(spList);
        setBookings(Array.isArray(bk) ? bk : []);
        setEquipment(eqList);
        setLoans(Array.isArray(ln) ? ln : []);
        setMembers(memList);
        setBookingForm((p) => ({
          ...p,
          space_id: spList[0]?.id ? String(spList[0].id) : "",
          member_id: memList[0]?.id ? String(memList[0].id) : "",
        }));
        setEquipForm((p) => ({
          ...p,
          equipment_id: eqList.find((e) => e.status === "AVAILABLE")?.id
            ? String(eqList.find((e) => e.status === "AVAILABLE").id)
            : "",
          member_id: memList[0]?.id ? String(memList[0].id) : "",
        }));
      } catch (err) {
        console.error(err);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleBookSpace = async (e) => {
    e.preventDefault();
    try {
      await createSpaceBooking({
        ...bookingForm,
        space_id: Number(bookingForm.space_id),
        member_id: Number(bookingForm.member_id),
      });
      toast.success("Space slot reserved");
      setBookingForm((p) => ({ ...p, purpose: "" }));
      await reloadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to reserve space"));
    }
  };

  const handleIssueEquipment = async (e) => {
    e.preventDefault();
    if (!equipForm.equipment_id || !equipForm.member_id) return;
    try {
      await issueEquipment(Number(equipForm.equipment_id), {
        member_id: Number(equipForm.member_id),
        hours: Number(equipForm.hours) || 24,
      });
      toast.success("Equipment issued");
      await reloadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to issue equipment"));
    }
  };

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Study Spaces &amp; Equipment Lending
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Reading room reservations with time-slot conflict checks and AV/laptop desk loans
          </p>
        </div>

        <div className="inline-flex rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
          <button
            type="button"
            onClick={() => setTab("spaces")}
            className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "spaces"
                ? "bg-[#1D4ED8] dark:bg-[#2563EB] text-white"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <TbArmchair size={15} strokeWidth={1.6} />
            <span>Study Spaces</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab("equipment")}
              className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                tab === "equipment"
                  ? "bg-[#1D4ED8] dark:bg-[#2563EB] text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <TbDevices size={15} strokeWidth={1.6} />
              <span>AV &amp; Equipment</span>
            </button>
          )}
        </div>
      </div>

      {tab === "spaces" || !isAdmin ? (
        <div className="grid grid-cols-1 xl:grid-cols-[350px_1fr] gap-6 items-start">
          <form
            onSubmit={handleBookSpace}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-3.5"
          >
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)] pb-2 border-b border-[var(--border-hairline)]">
              Reserve Room / Desk
            </h2>

            <select
              value={bookingForm.space_id}
              onChange={(e) => setBookingForm((p) => ({ ...p, space_id: e.target.value }))}
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
            >
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.code}] {s.name} (Cap {s.capacity})
                </option>
              ))}
            </select>

            {isAdmin && (
              <select
                value={bookingForm.member_id}
                onChange={(e) => setBookingForm((p) => ({ ...p, member_id: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.member_code ? `[${m.member_code}] ` : ""}
                    {m.full_name}
                  </option>
                ))}
              </select>
            )}

            <input
              type="date"
              value={bookingForm.booking_date}
              onChange={(e) => setBookingForm((p) => ({ ...p, booking_date: e.target.value }))}
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px]"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="time"
                value={bookingForm.start_time}
                onChange={(e) => setBookingForm((p) => ({ ...p, start_time: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px]"
              />
              <input
                type="time"
                value={bookingForm.end_time}
                onChange={(e) => setBookingForm((p) => ({ ...p, end_time: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px]"
              />
            </div>

            <input
              type="text"
              placeholder="Purpose (Optional)"
              value={bookingForm.purpose}
              onChange={(e) => setBookingForm((p) => ({ ...p, purpose: e.target.value }))}
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
            />

            <button
              type="submit"
              className="h-9 w-full rounded-[4px] bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <TbPlus size={16} />
              <span>Book Slot</span>
            </button>
          </form>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">Space</th>
                  <th className="px-4 py-2.5">Patron</th>
                  <th className="px-4 py-2.5">Date &amp; Slot</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-[13px] text-[var(--text-muted)]">
                      No room or desk bookings found.
                    </td>
                  </tr>
                ) : (
                  bookings.map((bk) => (
                    <tr key={bk.id} className="border-b border-[var(--border-hairline)] last:border-b-0 text-[13px]">
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        [{bk.space_code}] {bk.space_name}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{bk.member_name}</td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {String(bk.booking_date).slice(0, 10)} · {bk.start_time}-{bk.end_time}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px]">
                          {bk.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isAdmin ? (
                          <div className="inline-flex gap-1.5">
                            {bk.status === "CONFIRMED" && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSpaceBookingStatus(bk.id, "CHECKED_IN").then(reloadAll)
                                }
                                className="h-7 px-2.5 rounded-[4px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[11px] font-medium cursor-pointer"
                              >
                                Check In
                              </button>
                            )}
                            {bk.status === "CHECKED_IN" && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSpaceBookingStatus(bk.id, "COMPLETED").then(reloadAll)
                                }
                                className="h-7 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[11px] cursor-pointer"
                              >
                                Complete
                              </button>
                            )}
                            {["CONFIRMED", "CHECKED_IN"].includes(bk.status) && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSpaceBookingStatus(bk.id, "CANCELLED").then(reloadAll)
                                }
                                className="p-1.5 rounded-[4px] border border-[var(--border-hairline)] text-[#B91C1C] cursor-pointer"
                              >
                                <TbX size={13} />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] font-mono text-[var(--text-muted)]">
                            Desk Managed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[350px_1fr] gap-6 items-start">
          <form
            onSubmit={handleIssueEquipment}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-3.5"
          >
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)] pb-2 border-b border-[var(--border-hairline)]">
              Issue AV / Equipment Item
            </h2>
            <select
              value={equipForm.equipment_id}
              onChange={(e) => setEquipForm((p) => ({ ...p, equipment_id: e.target.value }))}
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
            >
              <option value="">Select available equipment...</option>
              {equipment
                .filter((e) => e.status === "AVAILABLE")
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    [{e.asset_tag}] {e.name}
                  </option>
                ))}
            </select>
            <select
              value={equipForm.member_id}
              onChange={(e) => setEquipForm((p) => ({ ...p, member_id: e.target.value }))}
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.member_code ? `[${m.member_code}] ` : ""}
                  {m.full_name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              placeholder="Loan hours (24)"
              value={equipForm.hours}
              onChange={(e) => setEquipForm((p) => ({ ...p, hours: e.target.value }))}
              className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[13px]"
            />
            <button
              type="submit"
              className="h-9 w-full rounded-[4px] bg-[#1D4ED8] text-white text-[13px] font-medium cursor-pointer"
            >
              Issue Equipment
            </button>
          </form>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)]">
                <tr className="h-10 text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">Asset</th>
                  <th className="px-4 py-2.5">Patron</th>
                  <th className="px-4 py-2.5">Due</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {loans.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-[13px] text-[var(--text-muted)]">
                      No equipment loans recorded.
                    </td>
                  </tr>
                ) : (
                  loans.map((ln) => (
                    <tr key={ln.id} className="border-b border-[var(--border-hairline)] last:border-b-0 text-[13px]">
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        [{ln.asset_tag}] {ln.equipment_name}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{ln.member_name}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">
                        {String(ln.due_at).replace("T", " ").slice(0, 16)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px]">
                          {ln.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {ln.status === "ISSUED" ? (
                          <button
                            type="button"
                            onClick={() =>
                              returnEquipment(ln.id).then(() => {
                                toast.success("Equipment returned");
                                reloadAll();
                              })
                            }
                            className="h-8 px-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[12px] cursor-pointer"
                          >
                            Return
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[12px] text-[#15803D] dark:text-[#34D399]">
                            <TbCheck size={14} /> Returned
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

export default Spaces;
