import BookModal from "./BookModal";
import BookForm from "./BookForm";

function EditBookModal({ open, book, onClose, onSuccess }) {
  return (
    <BookModal open={open} title="Edit Book" onClose={onClose}>
      <BookForm book={book} onSuccess={onSuccess} />
    </BookModal>
  );
}

export default EditBookModal;
