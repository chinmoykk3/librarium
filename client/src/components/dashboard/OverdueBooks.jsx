import Card from "../common/Card";
import { AlertTriangle, BookOpen, UserRound } from "lucide-react";

function OverdueBooks({ books = [] }) {
  return (
    <Card>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="bg-red-500/20 p-3 rounded-xl">
          <AlertTriangle className="text-red-400" size={24} />
        </div>

        <div>
          <h2 className="text-2xl font-bold text-white">Overdue Books</h2>

          <p className="text-gray-400 text-sm">
            Books that require immediate attention
          </p>
        </div>
      </div>

      {books.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10">
          <AlertTriangle size={48} className="text-green-500 mb-3" />

          <p className="text-green-400 font-medium">No overdue books 🎉</p>
        </div>
      ) : (
        <div className="space-y-4">
          {books.map((book, index) => (
            <div
              key={index}
              className="bg-[#1F2937] rounded-xl p-4 hover:bg-[#273549] transition"
            >
              <div className="flex justify-between items-start">
                <div className="flex gap-4">
                  <div className="w-12 h-12 rounded-xl bg-red-500/20 flex items-center justify-center">
                    <BookOpen className="text-red-400" size={22} />
                  </div>

                  <div>
                    <h3 className="text-white font-semibold">{book.title}</h3>

                    <div className="flex items-center gap-2 mt-1">
                      <UserRound size={14} className="text-gray-400" />

                      <span className="text-gray-400 text-sm">
                        {book.full_name}
                      </span>
                    </div>
                  </div>
                </div>

                <span className="bg-red-500 text-white text-xs px-3 py-1 rounded-full">
                  {book.overdueDays} Days
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default OverdueBooks;
