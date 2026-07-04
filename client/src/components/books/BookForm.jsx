import { useState } from "react";

function BookForm({ onSubmit }) {
  const [image, setImage] = useState(null);

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <input
        name="title"
        placeholder="Book Title"
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        name="author"
        placeholder="Author"
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        name="category"
        placeholder="Category"
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        name="isbn"
        placeholder="ISBN"
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        type="number"
        name="quantity"
        placeholder="Quantity"
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input
        type="number"
        name="published_year"
        placeholder="Published Year"
        className="w-full p-3 rounded bg-[#1F2937] text-white"
      />

      <input type="file" onChange={(e) => setImage(e.target.files[0])} />

      <button
        className="
        bg-cyan-600
        px-6
        py-3
        rounded-xl
        text-white
        "
      >
        Save Book
      </button>
    </form>
  );
}

export default BookForm;
