import BookModal from "./BookModal";
import BookForm from "./BookForm";

function AddBookModal({ open, onClose, onSuccess }) {
  return (
    <BookModal open={open} title="Add New Book" onClose={onClose}>
      <BookForm onSuccess={onSuccess} />
    </BookModal>
  );
}

export default AddBookModal;
