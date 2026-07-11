const db = require("../config/db");

// Get all fines
exports.getFines = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        borrowings.id,
        books.title,
        members.full_name,
        borrowings.issue_date,
        borrowings.due_date,
        borrowings.return_date,
        borrowings.status,
        borrowings.fine,
        borrowings.fine_paid,

        GREATEST(DATEDIFF(CURDATE(), borrowings.due_date),0) AS late_days

      FROM borrowings

      JOIN books
      ON books.id = borrowings.book_id

      JOIN members
      ON members.id = borrowings.member_id
    `);

    const finePerDay = 5;

    for (const item of rows) {
      const fine = item.late_days * finePerDay;

      item.fine = fine;

      await db.query(
        `
    UPDATE borrowings
    SET fine = ?
    WHERE id = ?
    `,
        [fine, item.id],
      );
    }

    res.json(rows);
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Unable to fetch fines",
    });
  }
};

// Mark fine as paid
exports.payFine = async (req, res) => {
  try {
    const { id } = req.params;

    await db.query(
      `
      UPDATE borrowings
      SET fine_paid = 1
      WHERE id = ?
      `,
      [id],
    );

    res.json({
      message: "Fine Paid Successfully",
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Unable to pay fine",
    });
  }
};
