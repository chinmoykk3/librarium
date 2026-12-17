import { useEffect, useState } from "react";
import Select from "react-select";
import { getBooks, getMembers, issueBook } from "../../services/borrowService";
import { toast } from "react-toastify";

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

  const [form, setForm] = useState({
    member_id: "",
    book_id: "",
  });

  useEffect(() => {
    let ignore = false;

    const loadData = async () => {
      try {
        const booksRes = await getBooks();
        const membersRes = await getMembers();

        if (!ignore) {
          setBooks(booksRes.data.filter((book) => Number(book.available) > 0));
          setMembers(membersRes.data);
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
    label: member.email
      ? `${member.full_name} (${member.email})`
      : member.full_name,
  }));

  const bookOptions = books.map((book) => ({
    value: book.id,
    label: `${book.title} — ${book.available} avail.${book.isbn ? ` · ${book.isbn}` : ""}`,
  }));

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.member_id || !form.book_id) {
      toast.error("Please select both a member and an available book");
      return;
    }

    try {
      await issueBook(form);
      toast.success("Book Issued Successfully");
      onSuccess();
    } catch (err) {
      console.error(err);
      toast.error("Unable to issue book");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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
          placeholder="Search and select member..."
          isClearable
          styles={selectStyles}
        />
      </div>

      <div>
        <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
          Available Book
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
          className="h-9 px-5 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors"
        >
          Issue Book
        </button>
      </div>
    </form>
  );
}

export default BorrowForm;
