import { useEffect, useState } from "react";
import { getBooks, getMembers, issueBook } from "../../services/borrowService";

import { toast } from "react-toastify";

function BorrowForm({ onSuccess }) {
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);

  const [form, setForm] = useState({
    member_id: "",
    book_id: "",
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const booksRes = await getBooks();
      const membersRes = await getMembers();

      // Only books that are available
      setBooks(booksRes.data.filter((book) => book.available > 0));

      setMembers(membersRes.data);
    } catch (err) {
      console.log(err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      await issueBook(form);

      toast.success("Book Issued Successfully");

      onSuccess();
    } catch (err) {
      console.log(err);
      toast.error("Unable to issue book");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <select
        value={form.member_id}
        onChange={(e) =>
          setForm({
            ...form,
            member_id: e.target.value,
          })
        }
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      >
        <option value="">Select Member</option>

        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.full_name}
          </option>
        ))}
      </select>

      <select
        value={form.book_id}
        onChange={(e) =>
          setForm({
            ...form,
            book_id: e.target.value,
          })
        }
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      >
        <option value="">Select Book</option>

        {books.map((book) => (
          <option key={book.id} value={book.id}>
            {book.title}
          </option>
        ))}
      </select>

      <button
        type="submit"
        className="w-full bg-cyan-600 hover:bg-cyan-700 py-3 rounded-xl text-white font-semibold"
      >
        Issue Book
      </button>
    </form>
  );
}

export default BorrowForm;
