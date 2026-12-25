const db = require("../config/db");
const { isStaffRole, resolveMemberForUser } = require("../utils/patronScope");

exports.getDashboard = async (req, res) => {
  try {
    const isStaff = !req.user || isStaffRole(req.user.role);
    const patronMember = !isStaff
      ? await resolveMemberForUser(req.user, { autoCreate: false })
      : null;

    // ===============================
    // Dashboard Statistics
    // ===============================

    const [[books]] = await db.query(
      "SELECT COUNT(*) AS totalBooks FROM books",
    );

    let totalMembersCount = 0;
    let issuedCount = 0;
    let overdueCount = 0;

    if (isStaff) {
      const [[members]] = await db.query(
        "SELECT COUNT(*) AS totalMembers FROM members",
      );
      const [[issued]] = await db.query(
        "SELECT COUNT(*) AS issuedBooks FROM borrowings WHERE status='Issued'",
      );
      const [[overdue]] = await db.query(`
        SELECT COUNT(*) AS overdueBooks
        FROM borrowings
        WHERE status='Issued'
        AND due_date < CURDATE()
      `);
      totalMembersCount = members.totalMembers;
      issuedCount = issued.issuedBooks;
      overdueCount = overdue.overdueBooks;
    } else if (patronMember) {
      const [[issued]] = await db.query(
        "SELECT COUNT(*) AS issuedBooks FROM borrowings WHERE member_id = ? AND status IN ('Issued','ISSUED','OVERDUE')",
        [patronMember.id],
      );
      const [[overdue]] = await db.query(
        `
        SELECT COUNT(*) AS overdueBooks
        FROM borrowings
        WHERE member_id = ?
        AND status IN ('Issued','ISSUED','OVERDUE')
        AND due_date < CURDATE()
        `,
        [patronMember.id],
      );
      issuedCount = issued.issuedBooks;
      overdueCount = overdue.overdueBooks;
    }

    // ===============================
    // Recent Books
    // ===============================

    const [recentBooks] = await db.query(`
      SELECT title, author
      FROM books
      ORDER BY id DESC
      LIMIT 5
    `);

    let recentMembers = [];
    let recentBorrowings = [];
    let overdueList = [];

    if (isStaff) {
      const [rm] = await db.query(`
        SELECT full_name, membership_type
        FROM members
        ORDER BY id DESC
        LIMIT 5
      `);
      recentMembers = rm;

      const [rb] = await db.query(`
        SELECT
          books.title,
          members.full_name,
          borrowings.status
        FROM borrowings
        JOIN books
          ON books.id = borrowings.book_id
        JOIN members
          ON members.id = borrowings.member_id
        ORDER BY borrowings.id DESC
        LIMIT 5
      `);
      recentBorrowings = rb;

      const [ol] = await db.query(`
        SELECT
          books.title,
          members.full_name,
          DATEDIFF(CURDATE(), borrowings.due_date) AS overdueDays
        FROM borrowings
        JOIN books
          ON books.id = borrowings.book_id
        JOIN members
          ON members.id = borrowings.member_id
        WHERE borrowings.status='Issued'
        AND borrowings.due_date < CURDATE()
      `);
      overdueList = ol;
    }

    const [mostBorrowedBooks] = await db.query(`
      SELECT
        books.title,
        COUNT(borrowings.id) AS totalBorrowed
      FROM borrowings
      JOIN books
        ON books.id = borrowings.book_id
      GROUP BY books.id
      ORDER BY totalBorrowed DESC
      LIMIT 5
    `);
    // ===============================
    // Monthly Borrowings
    // ===============================

    const [monthlyBorrowings] = await db.query(`
      SELECT
        MONTHNAME(issue_date) AS month,
        COUNT(*) AS total
      FROM borrowings
      GROUP BY MONTH(issue_date), MONTHNAME(issue_date)
      ORDER BY MONTH(issue_date)
    `);

    // ===============================
    // Books by Category
    // ===============================

    const [booksByCategory] = await db.query(`
     SELECT
      category,
      COUNT(*) AS total
      FROM books
      GROUP BY category
      ORDER BY total DESC
      LIMIT 8;
    `);

    const [dailyActivity] = patronMember
      ? await db.query(
          `
          SELECT
            DATE_FORMAT(DATE(issue_date), '%Y-%m-%d') AS date,
            COUNT(*) AS count
          FROM borrowings
          WHERE member_id = ?
            AND issue_date >= DATE_SUB(CURDATE(), INTERVAL 364 DAY)
          GROUP BY DATE_FORMAT(DATE(issue_date), '%Y-%m-%d')
          ORDER BY date ASC
          `,
          [patronMember.id],
        )
      : isStaff
        ? await db.query(`
            SELECT
              DATE_FORMAT(DATE(issue_date), '%Y-%m-%d') AS date,
              COUNT(*) AS count
            FROM borrowings
            WHERE issue_date >= DATE_SUB(CURDATE(), INTERVAL 364 DAY)
            GROUP BY DATE_FORMAT(DATE(issue_date), '%Y-%m-%d')
            ORDER BY date ASC
          `)
        : [[]];

    // ===============================
    // Response
    // ===============================

    res.json({
      totalBooks: books.totalBooks,
      totalMembers: totalMembersCount,
      issuedBooks: issuedCount,
      overdueBooks: overdueCount,

      recentBooks,
      recentMembers,
      recentBorrowings,

      mostBorrowedBooks,
      overdueList,

      monthlyBorrowings,
      booksByCategory,
      dailyActivity,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Dashboard Error",
    });
  }
};
