import { useEffect, useState } from "react";
import { TbCalendarEvent, TbListDetails, TbPlus } from "react-icons/tb";
import { toast } from "react-toastify";

import MainLayout from "../layouts/MainLayout";
import { extractErrorMessage } from "../api/axios";
import { getV1Members, getMembers, getMyMemberProfile } from "../services/memberService";
import { getBooks } from "../services/bookService";
import { useAuth } from "../context/AuthContext";
import { getStoredUser, isAdminUser } from "../utils/roles";
import {
  getEvents,
  createEvent,
  rsvpEvent,
  getReadingLists,
  createReadingList,
  addReadingListItem,
} from "../services/phase3Service";

function Events() {
  const auth = useAuth();
  const isAdmin = isAdminUser(getStoredUser(auth?.user));
  const [tab, setTab] = useState("events");
  const [events, setEvents] = useState([]);
  const [lists, setLists] = useState([]);
  const [members, setMembers] = useState([]);
  const [books, setBooks] = useState([]);
  const [rsvpMemberId, setRsvpMemberId] = useState("");

  const [eventForm, setEventForm] = useState({
    title: "",
    event_type: "WORKSHOP",
    speaker: "",
    event_date: new Date().toISOString().slice(0, 10),
    start_time: "14:00",
    end_time: "15:30",
    capacity: "40",
  });

  const [listForm, setListForm] = useState({
    title: "",
    department: "",
    semester: "Fall 2026",
    course_code: "",
    book_id: "",
  });

  const reloadAll = async () => {
    const [ev, rl] = await Promise.all([
      getEvents().catch(() => []),
      getReadingLists().catch(() => []),
    ]);
    setEvents(Array.isArray(ev) ? ev : []);
    setLists(Array.isArray(rl) ? rl : []);
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [ev, rl, mem, bkRes] = await Promise.all([
          getEvents().catch(() => []),
          getReadingLists().catch(() => []),
          isAdmin
            ? getV1Members({ limit: 100 }).catch(async () => {
                const legacy = await getMembers();
                return legacy.data?.data ?? legacy.data ?? [];
              })
            : getMyMemberProfile()
                .then((me) => (me ? [me] : []))
                .catch(() => []),
          getBooks().catch(() => ({ data: [] })),
        ]);
        if (!active) return;
        const memList = Array.isArray(mem) ? mem : mem?.items ?? [];
        const bkList = bkRes?.data?.data ?? bkRes?.data ?? [];
        setEvents(Array.isArray(ev) ? ev : []);
        setLists(Array.isArray(rl) ? rl : []);
        setMembers(memList);
        setBooks(Array.isArray(bkList) ? bkList : []);
        if (memList[0]?.id) setRsvpMemberId(String(memList[0].id));
        if (bkList[0]?.id) setListForm((p) => ({ ...p, book_id: String(bkList[0].id) }));
      } catch (err) {
        console.error(err);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    try {
      await createEvent({
        ...eventForm,
        capacity: Number(eventForm.capacity) || 40,
      });
      toast.success("Library event scheduled");
      setEventForm((p) => ({ ...p, title: "", speaker: "" }));
      await reloadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to schedule event"));
    }
  };

  const handleRsvp = async (eventId) => {
    if (isAdmin && !rsvpMemberId) {
      toast.error("Select a patron for RSVP");
      return;
    }
    try {
      const reg = await rsvpEvent(
        eventId,
        rsvpMemberId ? Number(rsvpMemberId) : undefined
      );
      toast.success(isAdmin ? `Patron ${reg.status}` : `RSVP confirmed: ${reg.status}`);
      await reloadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, "RSVP failed"));
    }
  };

  const handleCreateList = async (e) => {
    e.preventDefault();
    try {
      const created = await createReadingList({
        title: listForm.title,
        department: listForm.department,
        semester: listForm.semester,
        course_code: listForm.course_code,
      });
      if (created?.id && listForm.book_id) {
        await addReadingListItem(created.id, { book_id: Number(listForm.book_id) });
      }
      toast.success("Reading list created");
      setListForm((p) => ({ ...p, title: "", course_code: "" }));
      await reloadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Unable to create reading list"));
    }
  };

  return (
    <MainLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Events &amp; Course Reading Lists
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Library workshops, patron RSVP queues, and faculty course reserve reading lists
          </p>
        </div>

        <div className="inline-flex rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
          <button
            type="button"
            onClick={() => setTab("events")}
            className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "events" ? "bg-[#1D4ED8] text-white" : "text-[var(--text-secondary)]"
            }`}
          >
            <TbCalendarEvent size={15} strokeWidth={1.6} />
            <span>Library Events</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("lists")}
            className={`h-8 px-3 rounded-[2px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "lists" ? "bg-[#1D4ED8] text-white" : "text-[var(--text-secondary)]"
            }`}
          >
            <TbListDetails size={15} strokeWidth={1.6} />
            <span>Reading Lists</span>
          </button>
        </div>
      </div>

      {tab === "events" ? (
        <div
          className={`grid grid-cols-1 ${
            isAdmin ? "xl:grid-cols-[350px_1fr]" : ""
          } gap-6 items-start`}
        >
          {isAdmin && (
            <form
              onSubmit={handleCreateEvent}
              className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-3"
            >
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] pb-2 border-b border-[var(--border-hairline)]">
                Schedule Event / Workshop
              </h2>
              <input
                type="text"
                required
                placeholder="Event Title"
                value={eventForm.title}
                onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
              />
              <input
                type="text"
                placeholder="Speaker / Host"
                value={eventForm.speaker}
                onChange={(e) => setEventForm((p) => ({ ...p, speaker: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  value={eventForm.event_date}
                  onChange={(e) => setEventForm((p) => ({ ...p, event_date: e.target.value }))}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[12px]"
                />
                <input
                  type="number"
                  min="1"
                  placeholder="Capacity"
                  value={eventForm.capacity}
                  onChange={(e) => setEventForm((p) => ({ ...p, capacity: e.target.value }))}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[12px]"
                />
              </div>
              <button
                type="submit"
                className="h-9 w-full rounded-[4px] bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <TbPlus size={16} />
                <span>Create Event</span>
              </button>
            </form>
          )}

          <div className="space-y-4">
            {isAdmin && (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-4 flex flex-wrap items-center gap-3">
                <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                  RSVP Patron Selector:
                </span>
                <select
                  value={rsvpMemberId}
                  onChange={(e) => setRsvpMemberId(e.target.value)}
                  className="h-9 flex-1 max-w-sm rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.member_code ? `[${m.member_code}] ` : ""}
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {events.length === 0 ? (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-10 text-center text-[13px] text-[var(--text-muted)]">
                No library events scheduled yet.
              </div>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <span className="font-mono text-[11px] text-[#1D4ED8] dark:text-[#60A5FA]">
                      {ev.event_type} · {String(ev.event_date).slice(0, 10)} ({ev.start_time}-{ev.end_time})
                    </span>
                    <h3 className="text-[16px] font-semibold text-[var(--text-primary)] mt-0.5">
                      {ev.title}
                    </h3>
                    <p className="text-[12px] text-[var(--text-secondary)] mt-1">
                      {ev.speaker ? `Host: ${ev.speaker} · ` : ""}
                      {ev.location || "Main Hall"} · Registered: {ev.registered_count ?? 0}/{ev.capacity}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRsvp(ev.id)}
                    className="h-9 px-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium cursor-pointer"
                  >
                    {isAdmin ? "Register Selected Patron" : "RSVP for Event"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 ${
            isAdmin ? "xl:grid-cols-[350px_1fr]" : ""
          } gap-6 items-start`}
        >
          {isAdmin && (
            <form
              onSubmit={handleCreateList}
              className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-3"
            >
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] pb-2 border-b border-[var(--border-hairline)]">
                Create Course Reading List
              </h2>
              <input
                type="text"
                required
                placeholder="List Title (e.g. CS-301 Systems Reserve)"
                value={listForm.title}
                onChange={(e) => setListForm((p) => ({ ...p, title: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Course Code"
                  value={listForm.course_code}
                  onChange={(e) => setListForm((p) => ({ ...p, course_code: e.target.value }))}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 font-mono text-[12px]"
                />
                <input
                  type="text"
                  placeholder="Department"
                  value={listForm.department}
                  onChange={(e) => setListForm((p) => ({ ...p, department: e.target.value }))}
                  className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[12px]"
                />
              </div>
              <select
                value={listForm.book_id}
                onChange={(e) => setListForm((p) => ({ ...p, book_id: e.target.value }))}
                className="h-9 w-full rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 text-[13px]"
              >
                {books.slice(0, 100).map((bk) => (
                  <option key={bk.id} value={bk.id}>
                    {bk.title}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-9 w-full rounded-[4px] bg-[#1D4ED8] text-white text-[13px] font-medium cursor-pointer"
              >
                Create Reading List
              </button>
            </form>
          )}

          <div className="space-y-4">
            {lists.length === 0 ? (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-10 text-center text-[13px] text-[var(--text-muted)]">
                No reading lists published yet.
              </div>
            ) : (
              lists.map((rl) => (
                <div
                  key={rl.id}
                  className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[6px] p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono text-[11px] text-[#1D4ED8] dark:text-[#60A5FA]">
                        {[rl.course_code, rl.department, rl.semester].filter(Boolean).join(" · ") || "CURATED"}
                      </span>
                      <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                        {rl.title}
                      </h3>
                    </div>
                    <span className="font-mono text-[12px] text-[var(--text-muted)]">
                      {(rl.items || []).length} titles
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-[4px]">
                    {(rl.items || []).map((item) => (
                      <div key={item.id} className="px-3.5 py-2 flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[var(--text-primary)]">{item.book_title}</span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {item.available ?? 0} avail.
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </MainLayout>
  );
}

export default Events;
