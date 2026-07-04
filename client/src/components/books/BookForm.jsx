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

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input
        name="title"
        placeholder="Book Title"
        value={form.title}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        name="author"
        placeholder="Author"
        value={form.author}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        name="category"
        placeholder="Category"
        value={form.category}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        name="isbn"
        placeholder="ISBN"
        value={form.isbn}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        type="number"
        name="quantity"
        placeholder="Quantity"
        value={form.quantity}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        type="number"
        name="published_year"
        placeholder="Published Year"
        value={form.published_year}
        onChange={handleChange}
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input type="file" onChange={(e) => setImage(e.target.files[0])} />

      <button
        type="submit"
        className="w-full bg-cyan-600 hover:bg-cyan-700 py-3 rounded-xl text-white font-semibold"
      >
        {book ? "Update Book" : "Save Book"}
      </button>
    </form>
  );
}

export default BookForm;
