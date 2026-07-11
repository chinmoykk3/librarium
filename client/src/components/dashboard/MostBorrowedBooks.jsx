import Card from "../common/Card";
import { Trophy, BookOpen } from "lucide-react";

function MostBorrowedBooks({ books = [] }) {
  const maxBorrow = books.length > 0 ? books[0].totalBorrowed : 1;

  return (
    <Card>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="bg-yellow-500/20 p-3 rounded-xl">
          <Trophy className="text-yellow-400" size={24} />
        </div>

        <div>
          <h2 className="text-2xl font-bold text-white">Most Borrowed Books</h2>

          <p className="text-gray-400 text-sm">
            Top performing books in the library
          </p>
        </div>
      </div>

      {books.length === 0 ? (
        <div className="text-center py-10 text-gray-400">
          No borrowing statistics available.
        </div>
      ) : (
        <div className="space-y-5">
          {books.map((book, index) => (
            <div key={index}>
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-cyan-500/20 flex items-center justify-center">
                    <BookOpen className="text-cyan-400" size={18} />
                  </div>

                  <div>
                    <h3 className="text-white font-medium">{book.title}</h3>

                    <p className="text-gray-400 text-xs">
                      #{index + 1} Most Borrowed
                    </p>
                  </div>
                </div>

                <span className="text-cyan-400 font-bold">
                  {book.totalBorrowed}
                </span>
              </div>

              <div className="w-full bg-gray-700 rounded-full h-2">
                <div
                  className="bg-cyan-500 h-2 rounded-full transition-all duration-700"
                  style={{
                    width: `${(book.totalBorrowed / maxBorrow) * 100}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default MostBorrowedBooks;
