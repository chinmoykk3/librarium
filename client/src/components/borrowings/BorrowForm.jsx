import { useEffect, useState } from "react";
import Select from "react-select";
import { TbBarcode, TbSearch } from "react-icons/tb";
import { toast } from "react-toastify";

import { extractErrorMessage } from "../../api/axios";
import { getCopyByBarcode } from "../../services/bookService";
import { scanMemberCard } from "../../services/memberService";
import {
  getBooks,
  getMembers,
  issueBookV1,
} from "../../services/borrowService";

const selectStyles = {
  control: (base, state) => ({
    ...base,
    backgroundColor: "var(--bg-elevated)",
    borderColor: state.isFocused ? "#2563EB" : "var(--border-strong)",
    boxShadow: state.isFocused ? "0 0 0 1px #2563EB" : "none",
    borderRadius: "4px",
    minHeight: "36px",
    fontSize: "13px",
    color: "var(--text-primary)",
    "&:hover": {
      borderColor: state.isFocused ? "#2563EB" : "var(--border-strong)",
    },
  }),
  menu: (base) => ({
    ...base,
    backgroundColor: "var(--bg-surface)",
    border: "1px solid var(--border-strong)",
    borderRadius: "4px",
    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.25)",
    zIndex: 60,
  }),
  menuList: (base) => ({
    ...base,
    padding: "4px",
  }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected
      ? "#2563EB"
      : state.isFocused
      ? "var(--bg-subtle)"
      : "transparent",
    color: state.isSelected ? "#FFFFFF" : "var(--text-primary)",
    borderRadius: "2px",
    fontSize: "13px",
    cursor: "pointer",
    "&:active": {
      backgroundColor: "#1D4ED8",
      color: "#FFFFFF",
    },
  }),
  singleValue: (base) => ({
    ...base,
    color: "var(--text-primary)",
  }),
  input: (base) => ({
    ...base,
    color: "var(--text-primary)",
  }),
  placeholder: (base) => ({
    ...base,
    color: "var(--text-muted)",
  }),
  indicatorSeparator: (base) => ({
    ...base,
    backgroundColor: "var(--border-hairline)",
  }),
  dropdownIndicator: (base) => ({
    ...base,
    color: "var(--text-secondary)",
    "&:hover": {
      color: "var(--text-primary)",
    },
  }),
  clearIndicator: (base) => ({
    ...base,
    color: "var(--text-secondary)",
    "&:hover": {
      color: "var(--text-primary)",
    },
  }),
  noOptionsMessage: (base) => ({
    ...base,
    color: "var(--text-muted)",
    fontSize: "13px",
  }),
};

function BorrowForm({ onSuccess }) {
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [copyLookup, setCopyLookup] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [cardLookup, setCardLookup] = useState(null);
  const [scanningCard, setScanningCard] = useState(false);

  const [form, setForm] = useState({
    member_id: "",
    card_barcode: "",
    book_id: "",
    copy_barcode: "",
  });

  useEffect(() => {
    let ignore = false;

    const loadData = async () => {
      try {
        const [booksRes, membersRes] = await Promise.all([
          getBooks(),
          getMembers(),
        ]);

        if (!ignore) {
          const bookRows = booksRes.data?.data ?? booksRes.data ?? [];
          const memberRows = membersRes.data?.data ?? membersRes.data ?? [];
          setBooks(
            Array.isArray(bookRows)
              ? bookRows.filter((book) => Number(book.available) > 0)
              : []
          );
          setMembers(Array.isArray(memberRows) ? memberRows : []);
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadData();

    return () => {
      ignore = true;
    };
  }, []);

  const memberOptions = members.map((member) => ({
    value: member.id,
    label: [
      member.member_code ? `[${member.member_code}]` : null,
      member.full_name,
      member.email ? `(${member.email})` : null,
    ]
      .filter(Boolean)
      .join(" "),
  }));

  const bookOptions = books.map((book) => ({
    value: book.id,
    label: `${book.title} — ${book.available} avail.${book.isbn ? ` · ${book.isbn}` : ""}`,
  }));

  const handleCardScanLookup = async () => {
    const code = form.card_barcode.trim();
    if (!code) {
      toast.error("Scan or enter a patron ID card barcode");
      return;
    }

    try {
      setScanningCard(true);
      const result = await scanMemberCard(code);
      setCardLookup(result);
      if (result?.member?.id) {
        setForm((prev) => ({
          ...prev,
          member_id: result.member.id,
        }));
      }
      if (result?.warnings?.some((w) => w.severity === "danger")) {
        toast.warning(result.warnings[0]?.message || "ID card verification warning");
      } else {
        toast.success(`Patron matched: ${result?.member?.full_name || code}`);
      }
    } catch (err) {
      setCardLookup(null);
      toast.error(extractErrorMessage(err, "ID card barcode not found"));
    } finally {
      setScanningCard(false);
    }
  };

  const handleBarcodeLookup = async () => {
    const code = form.copy_barcode.trim();
    if (!code) {
      toast.error("Enter a copy barcode to look up");
      return;
    }

    try {
      setLookingUp(true);
      const result = await getCopyByBarcode(code);
      setCopyLookup(result);
      if (result?.book_id) {
        setForm((prev) => ({
          ...prev,
          book_id: result.book_id,
        }));
      }
    } catch (err) {
      setCopyLookup(null);
      toast.error(extractErrorMessage(err, "Barcode not found"));
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const trimmedBarcode = form.copy_barcode.trim();
    if (!form.member_id || (!form.book_id && !trimmedBarcode)) {
      toast.error(
        "Select a member and either scan a copy barcode or choose a book"
      );
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        member_id: form.member_id,
      };
      if (form.card_barcode.trim()) {
        payload.card_barcode = form.card_barcode.trim();
      }
      if (form.book_id) payload.book_id = form.book_id;
      if (trimmedBarcode) payload.copy_barcode = trimmedBarcode;

      await issueBookV1(payload);
      toast.success("Book Issued Successfully");
      onSuccess();
    } catch (err) {
      console.error(err);
      toast.error(extractErrorMessage(err, "Unable to issue book"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="borrow-card-barcode"
          className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Patron ID Card Barcode (Optional — Scan or Enter)
        </label>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <TbBarcode
              size={16}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              id="borrow-card-barcode"
              type="text"
              value={form.card_barcode}
              onChange={(e) => {
                setCardLookup(null);
                setForm((prev) => ({
                  ...prev,
                  card_barcode: e.target.value,
                }));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleCardScanLookup();
                }
              }}
              placeholder="e.g. ID-00001-01 or LIB-2026-00001"
              className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <button
            type="button"
            onClick={handleCardScanLookup}
            disabled={scanningCard}
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <TbSearch size={15} strokeWidth={1.6} />
            <span>{scanningCard ? "Scanning..." : "Scan ID"}</span>
          </button>
        </div>

        {cardLookup && (
          <div className="mt-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
            <div className="min-w-0">
              <p className="font-medium text-[var(--text-primary)] truncate">
                {cardLookup.member?.full_name}
              </p>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                {cardLookup.card?.card_number || cardLookup.member?.member_code} ·{" "}
                Loans: {cardLookup.obligations?.active_loans ?? 0}/
                {cardLookup.obligations?.max_active_loans ?? 3}
              </p>
            </div>
            <span
              className={`rounded-[2px] border px-2 py-0.5 font-mono text-[11px] shrink-0 ${
                cardLookup.can_borrow
                  ? "border-[#BBF7D0] dark:border-[#065F46] bg-[#F0FDF4] dark:bg-[#064E3B]/40 text-[#15803D] dark:text-[#34D399]"
                  : "border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 text-[#B91C1C] dark:text-[#F87171]"
              }`}
            >
              {cardLookup.card?.status || (cardLookup.can_borrow ? "VERIFIED" : "HOLD")}
            </span>
          </div>
        )}
      </div>

      <div>
        <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
          Member
        </label>
        <Select
          options={memberOptions}
          value={memberOptions.find((opt) => opt.value === form.member_id) || null}
          onChange={(selected) =>
            setForm((prev) => ({
              ...prev,
              member_id: selected ? selected.value : "",
            }))
          }
          placeholder="Search member by name, code, or email..."
          isClearable
          styles={selectStyles}
        />
      </div>

      <div>
        <label
          htmlFor="borrow-copy-barcode"
          className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Copy Barcode (Optional — Scan or Enter)
        </label>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <TbBarcode
              size={16}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              id="borrow-copy-barcode"
              type="text"
              value={form.copy_barcode}
              onChange={(e) => {
                setCopyLookup(null);
                setForm((prev) => ({
                  ...prev,
                  copy_barcode: e.target.value,
                }));
              }}
              placeholder="e.g. ACC-1-1"
              className="h-9 w-full pl-9 pr-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <button
            type="button"
            onClick={handleBarcodeLookup}
            disabled={lookingUp}
            className="h-9 px-3 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <TbSearch size={15} strokeWidth={1.6} />
            <span>{lookingUp ? "Checking..." : "Lookup"}</span>
          </button>
        </div>

        {copyLookup && (
          <div className="mt-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
            <div className="min-w-0">
              <p className="font-medium text-[var(--text-primary)] truncate">
                {copyLookup.title || copyLookup.book_title || "Matched Copy"}
              </p>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                {copyLookup.barcode} · {copyLookup.shelf_location || "Main Stack"}
              </p>
            </div>
            <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)] shrink-0">
              {copyLookup.status || "AVAILABLE"}
            </span>
          </div>
        )}
      </div>

      <div>
        <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
          Available Book {form.copy_barcode.trim() ? "(Auto-resolved by barcode if omitted)" : ""}
        </label>
        <Select
          options={bookOptions}
          value={bookOptions.find((opt) => opt.value === form.book_id) || null}
          onChange={(selected) =>
            setForm((prev) => ({
              ...prev,
              book_id: selected ? selected.value : "",
            }))
          }
          placeholder="Search available catalog holdings..."
          isClearable
          styles={selectStyles}
        />
      </div>

      <div className="pt-2 border-t border-[var(--border-hairline)] flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="h-9 px-5 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
        >
          {submitting ? "Issuing..." : "Issue Book"}
        </button>
      </div>
    </form>
  );
}

export default BorrowForm;
