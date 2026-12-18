import { useState } from "react";
import { TbSearch } from "react-icons/tb";
import { toast } from "react-toastify";

import { extractErrorMessage } from "../../api/axios";
import {
  addBook,
  updateBook,
  lookupBookByIsbn,
} from "../../services/bookService";

function createInitialForm(book) {
  if (!book) {
    return {
      title: "",
      author: "",
      category: "",
      isbn: "",
      quantity: "",
      published_year: "",
    };
  }
  return {
    title: book.title || "",
    author: book.author || "",
    category: book.category || "",
    isbn: book.isbn || book.isbn_13 || "",
    quantity: book.quantity ?? "",
    published_year: book.published_year ?? "",
  };
}

function BookForm({ book, onSuccess }) {
  const [form, setForm] = useState(() => createInitialForm(book));
  const [image, setImage] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleIsbnLookup = async () => {
    const isbn = String(form.isbn || "").trim();
    if (!isbn) {
      toast.error("Enter an ISBN-10 or ISBN-13 first");
      return;
    }

    try {
      setLookingUp(true);
      const result = await lookupBookByIsbn(isbn);
      const meta = result?.book || result;

      if (!meta || (!meta.title && !meta.author)) {
        toast.info("No bibliographic metadata found for that ISBN");
        return;
      }

      setForm((prev) => ({
        ...prev,
        title: meta.title || prev.title,
        author: Array.isArray(meta.authors)
          ? meta.authors.join(", ")
          : meta.author || prev.author,
        category: meta.category || prev.category,
        published_year: meta.published_year || prev.published_year,
        isbn: meta.isbn_13 || meta.isbn || prev.isbn,
      }));
      toast.success("Metadata populated from ISBN lookup");
    } catch (err) {
      toast.error(extractErrorMessage(err, "ISBN metadata lookup failed"));
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSubmitting(true);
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
      toast.error(extractErrorMessage(err, "Unable to save book record"));
    } finally {
      setSubmitting(false);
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
          <label className={labelClass} htmlFor="book-isbn">
            ISBN (Auto-Lookup Supported)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="book-isbn"
              name="isbn"
              placeholder="978-0-13-449416-6"
              value={form.isbn}
              onChange={handleChange}
              className={`${inputClass} font-mono tabular-nums`}
            />
            <button
              type="button"
              onClick={handleIsbnLookup}
              disabled={lookingUp}
              className="h-9 px-3 shrink-0 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <TbSearch size={15} strokeWidth={1.6} />
              <span>{lookingUp ? "Looking up..." : "Auto-Fill"}</span>
            </button>
          </div>
        </div>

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

        <div className="sm:col-span-2">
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
          disabled={submitting}
          className="h-9 px-5 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
        >
          {submitting ? "Saving..." : book ? "Update Book" : "Save Book"}
        </button>
      </div>
    </form>
  );
}

export default BookForm;
