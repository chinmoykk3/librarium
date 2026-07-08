import Card from "../common/Card";

function OverdueBooks() {
  return (
    <Card>
      <h2 className="text-2xl font-bold text-white mb-6">Overdue Books</h2>

      <p className="text-gray-400">No overdue books 🎉</p>
    </Card>
  );
}

export default OverdueBooks;
