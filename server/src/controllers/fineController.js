const db = require("../config/db");
const activityService = require("../services/activityService");

// ========================================
// Get All Fines
// ========================================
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

// ========================================
// Pay Fine
// ========================================
exports.payFine = async (req, res) => {
  try {
    const { id } = req.params;

    // Get Borrow Details
    const [[borrow]] = await db.query(
      `
      SELECT
        books.title,
        members.full_name,
        borrowings.fine
      FROM borrowings

      JOIN books
      ON books.id = borrowings.book_id

      JOIN members
      ON members.id = borrowings.member_id

      WHERE borrowings.id = ?
      `,
      [id],
    );

    if (!borrow) {
      return res.status(404).json({
        message: "Borrow record not found",
      });
    }

    // Mark Fine Paid
    await db.query(
      `
      UPDATE borrowings
      SET fine_paid = 1
      WHERE id = ?
      `,
      [id],
    );

    // Activity Log
    await activityService.addActivity({
      title: "Fine Paid",
      message: `₹${borrow.fine} fine paid by ${borrow.full_name} for "${borrow.title}".`,
      type: "fine",
    });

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
