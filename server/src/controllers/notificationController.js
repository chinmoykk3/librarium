const db = require("../config/db");

exports.getNotifications = async (req, res) => {
  try {
    const notifications = [];

    // Overdue Books
    const [overdue] = await db.query(`
      SELECT
        books.title,
        members.full_name,
        DATEDIFF(CURDATE(), borrowings.due_date) AS days
      FROM borrowings
      JOIN books ON books.id = borrowings.book_id
      JOIN members ON members.id = borrowings.member_id
      WHERE borrowings.status='Issued'
      AND borrowings.due_date < CURDATE()
      LIMIT 5
    `);

    overdue.forEach((item) => {
      notifications.push({
        type: "overdue",
        title: item.title,
        message: `${item.full_name} has overdue book (${item.days} days)`,
      });
    });

    // Low Stock Books
    const [lowStock] = await db.query(`
      SELECT title, available
      FROM books
      WHERE available <= 2
      LIMIT 5
    `);

    lowStock.forEach((item) => {
      notifications.push({
        type: "stock",
        title: item.title,
        message: `Only ${item.available} copies remaining`,
      });
    });

    // Recent Members
    const [members] = await db.query(`
      SELECT full_name
      FROM members
      ORDER BY id DESC
      LIMIT 5
    `);

    members.forEach((item) => {
      notifications.push({
        type: "member",
        title: item.full_name,
        message: "New member registered",
      });
    });

    res.json(notifications);
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Notification Error",
    });
  }
};
