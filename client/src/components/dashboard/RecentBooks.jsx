import Card from "../common/Card";
import { BookOpen, ArrowRight } from "lucide-react";

function RecentBooks({ books = [] }) {
  return (
    <Card>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white">Recent Books</h2>

          <p className="text-gray-400 text-sm">
            Latest books added to the library
          </p>
        </div>

        <span className="bg-cyan-500/20 text-cyan-400 px-3 py-1 rounded-full text-sm">
          {books.length} Books
        </span>
      </div>

      {books.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12">
          <BookOpen size={48} className="text-gray-600 mb-3" />

          <p className="text-gray-400">No recent books found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {books.map((book, index) => (
            <div
              key={index}
              className="flex items-center justify-between bg-[#1F2937] rounded-xl p-4 hover:bg-[#273549] transition duration-300"
            >
              {/* Left */}
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/20 flex items-center justify-center">
                  <BookOpen className="text-cyan-400" size={22} />
                </div>

                <div>
                  <h3 className="text-white font-semibold">{book.title}</h3>

                  <p className="text-gray-400 text-sm">{book.author}</p>
                </div>
              </div>

              {/* Right */}
              <ArrowRight size={18} className="text-gray-500" />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default RecentBooks;
