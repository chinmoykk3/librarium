const db = require("../config/db");

exports.globalSearch = async (req, res) => {
  try {
    const keyword = `%${req.query.q || ""}%`;
    const roleUpper = String(req.user?.role || "").trim().toUpperCase();
    const isStaff = ["ADMIN", "SUPER_ADMIN", "LIBRARIAN", "ASSISTANT"].includes(roleUpper);

    // =========================
    // Books
    // =========================

    const [books] = await db.query(
      `
      SELECT
        id,
        title,
        author
      FROM books
      WHERE
        title LIKE ?
        OR author LIKE ?
      LIMIT 5
      `,
      [keyword, keyword],
    );

    let members = [];
    let borrowings = [];

    if (isStaff) {
      const [memberRows] = await db.query(
        `
        SELECT
          id,
          full_name
        FROM members
        WHERE
          full_name LIKE ?
        LIMIT 5
        `,
        [keyword],
      );
      members = memberRows;

      const [borrowRows] = await db.query(
        `
        SELECT
          borrowings.id,
          books.title,
          members.full_name
        FROM borrowings
        JOIN books
          ON books.id = borrowings.book_id
        JOIN members
          ON members.id = borrowings.member_id
        WHERE
          books.title LIKE ?
          OR members.full_name LIKE ?
        LIMIT 5
        `,
        [keyword, keyword],
      );
      borrowings = borrowRows;
    }

    const results = [];

    books.forEach((book) => {
      results.push({
        type: "book",
        id: book.id,
        title: book.title,
        subtitle: book.author,
      });
    });

    members.forEach((member) => {
      results.push({
        type: "member",
        id: member.id,
        title: member.full_name,
        subtitle: "Library Member",
      });
    });

    borrowings.forEach((item) => {
      results.push({
        type: "borrowing",
        id: item.id,
        title: item.title,
        subtitle: item.full_name,
      });
    });

    res.json(results);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Search Failed",
    });
  }
};
