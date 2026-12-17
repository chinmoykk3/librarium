import { useEffect, useState } from "react";
import { addBook, updateBook } from "../../services/bookService";
import { toast } from "react-toastify";

function BookForm({ book, onSuccess }) {
  const [form, setForm] = useState({
    title: "",
    author: "",
    category: "",
    isbn: "",
    quantity: "",
    published_year: "",
  });

  const [image, setImage] = useState(null);

  useEffect(() => {
    if (book) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        title: book.title || "",
        author: book.author || "",
        category: book.category || "",
        isbn: book.isbn || "",
        quantity: book.quantity || "",
        published_year: book.published_year || "",
      });
    } else {
      setForm({
        title: "",
        author: "",
        category: "",
        isbn: "",
        quantity: "",
        published_year: "",
      });
      setImage(null);
    }
  }, [book]);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const data = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        data.append(key, value);
      });

      if (image) {
        data.append("image", image);
      }

      if (book) {
        data.append("available", book.available);
        await updateBook(book.id, data);
        toast.success("Book Updated Successfully");
      } else {
        await addBook(data);
        toast.success("Book Added Successfully");
      }

      onSuccess();
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  const inputClass =
    "h-9 w-full px-3 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]";

  const labelClass =
    "block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="book-title">
            Book Title
          </label>
          <input
            id="book-title"
            name="title"
            placeholder="Enter book title"
            value={form.title}
            onChange={handleChange}
            className={inputClass}
            required
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="book-author">
            Author
          </label>
          <input
            id="book-author"
            name="author"
            placeholder="Author full name"
            value={form.author}
            onChange={handleChange}
            className={inputClass}
            required
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="book-category">
            Category
          </label>
          <input
            id="book-category"
            name="category"
            placeholder="e.g. Computer Science"
            value={form.category}
            onChange={handleChange}
            className={inputClass}
            required
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="book-isbn">
            ISBN
          </label>
          <input
            id="book-isbn"
            name="isbn"
            placeholder="978-0-00-000000-0"
            value={form.isbn}
            onChange={handleChange}
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="book-year">
            Published Year
          </label>
          <input
            id="book-year"
            type="number"
            name="published_year"
            placeholder="YYYY"
            value={form.published_year}
            onChange={handleChange}
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="book-quantity">
            Quantity
          </label>
          <input
            id="book-quantity"
            type="number"
            name="quantity"
            placeholder="Total copies"
            value={form.quantity}
            onChange={handleChange}
            className={`${inputClass} font-mono tabular-nums`}
            required
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="book-cover">
            Cover Image
          </label>
          <input
            id="book-cover"
            type="file"
            accept="image/*"
            onChange={(e) => setImage(e.target.files[0])}
            className="block w-full text-[12px] text-[var(--text-secondary)] file:mr-3 file:h-9 file:px-3 file:rounded-[4px] file:border file:border-[var(--border-strong)] file:bg-[var(--bg-elevated)] file:text-[12px] file:font-medium file:text-[var(--text-primary)] hover:file:bg-[var(--bg-subtle)] cursor-pointer"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-[var(--border-hairline)] flex justify-end">
        <button
          type="submit"
          className="h-9 px-5 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors"
        >
          {book ? "Update Book" : "Save Book"}
        </button>
      </div>
    </form>
  );
}

export default BookForm;
