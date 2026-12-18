const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");
const db = require("../../config/db");
const { AppError } = require("../../middleware/errorHandler");
const { sanitizeCsvCell } = require("../../utils/csvSafe");

const formatDateOnly = (val) => {
  if (!val) return "-";
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
    return val.trim().slice(0, 10);
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "-" : d.toISOString().slice(0, 10);
};

const paiseToRupeesStr = (paise) => (Number(paise || 0) / 100).toFixed(2);

/**
 * Institutional KPI summary, inventory copy breakdown, financial summary, and circulation trends.
 */
exports.getAnalyticsSummary = async () => {
  const [[booksRow]] = await db.query(
    "SELECT COUNT(*) AS totalBooks FROM books WHERE deleted_at IS NULL",
  );
  const [[copiesRow]] = await db.query(`
    SELECT
      COUNT(*) AS totalCopies,
      SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) AS availableCopies,
      SUM(CASE WHEN status = 'ISSUED' THEN 1 ELSE 0 END) AS issuedCopies,
      SUM(CASE WHEN status = 'RESERVED' THEN 1 ELSE 0 END) AS reservedCopies,
      SUM(CASE WHEN status = 'MAINTENANCE' THEN 1 ELSE 0 END) AS maintenanceCopies,
      SUM(CASE WHEN status = 'LOST' THEN 1 ELSE 0 END) AS lostCopies
    FROM book_copies
  `);
  const [[membersRow]] = await db.query(`
    SELECT
      COUNT(*) AS totalMembers,
      SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeMembers
    FROM members
    WHERE deleted_at IS NULL
  `);
  const [[borrowingsRow]] = await db.query(`
    SELECT
      SUM(CASE WHEN status IN ('Issued', 'ISSUED', 'OVERDUE') THEN 1 ELSE 0 END) AS activeBorrowings,
      SUM(CASE WHEN status IN ('Returned', 'RETURNED') THEN 1 ELSE 0 END) AS returnedBorrowings,
      SUM(CASE WHEN status = 'OVERDUE' OR (status IN ('Issued', 'ISSUED') AND due_date < CURDATE()) THEN 1 ELSE 0 END) AS overdueBorrowings,
      COUNT(*) AS totalBorrowings
    FROM borrowings
  `);
  const [[reservationsRow]] = await db.query(`
    SELECT
      SUM(CASE WHEN status = 'QUEUED' THEN 1 ELSE 0 END) AS queuedHolds,
      SUM(CASE WHEN status = 'READY' THEN 1 ELSE 0 END) AS readyHolds
    FROM reservations
  `);
  const [[finesRow]] = await db.query(`
    SELECT
      COALESCE(SUM(assessed_paise), 0) AS assessedPaise,
      COALESCE(SUM(paid_paise), 0) AS paidPaise,
      COALESCE(SUM(waived_paise), 0) AS waivedPaise,
      COALESCE(SUM(GREATEST(assessed_paise - paid_paise - waived_paise, 0)), 0) AS outstandingPaise
    FROM fines
  `);

  const [categoryData] = await db.query(`
    SELECT COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category, COUNT(*) AS value
    FROM books
    WHERE deleted_at IS NULL
    GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')
    ORDER BY value DESC
  `);

  const [monthlyBorrowings] = await db.query(`
    SELECT
      DATE_FORMAT(issue_date, '%Y-%m') AS month_key,
      DATE_FORMAT(issue_date, '%b %Y') AS month,
      COUNT(*) AS total
    FROM borrowings
    GROUP BY YEAR(issue_date), MONTH(issue_date), DATE_FORMAT(issue_date, '%Y-%m'), DATE_FORMAT(issue_date, '%b %Y')
    ORDER BY YEAR(issue_date), MONTH(issue_date)
  `);

  return {
    totalBooks: Number(booksRow?.totalBooks || 0),
    totalCopies: Number(copiesRow?.totalCopies || 0),
    availableCopies: Number(copiesRow?.availableCopies || 0),
    issuedCopies: Number(copiesRow?.issuedCopies || 0),
    reservedCopies: Number(copiesRow?.reservedCopies || 0),
    maintenanceCopies: Number(copiesRow?.maintenanceCopies || 0),
    lostCopies: Number(copiesRow?.lostCopies || 0),
    totalMembers: Number(membersRow?.totalMembers || 0),
    activeMembers: Number(membersRow?.activeMembers || 0),
    activeBorrowings: Number(borrowingsRow?.activeBorrowings || 0),
    returnedBorrowings: Number(borrowingsRow?.returnedBorrowings || 0),
    overdueBorrowings: Number(borrowingsRow?.overdueBorrowings || 0),
    totalBorrowings: Number(borrowingsRow?.totalBorrowings || 0),
    queuedHolds: Number(reservationsRow?.queuedHolds || 0),
    readyHolds: Number(reservationsRow?.readyHolds || 0),
    fines: {
      assessed_paise: Number(finesRow?.assessedPaise || 0),
      paid_paise: Number(finesRow?.paidPaise || 0),
      waived_paise: Number(finesRow?.waivedPaise || 0),
      outstanding_paise: Number(finesRow?.outstandingPaise || 0),
    },
    categoryData,
    monthlyBorrowings,
  };
};

/**
 * Collection turnover & utilization report (loans per copy, hot titles needing additional copies).
 */
exports.getTurnoverAnalytics = async ({ limit = 25 } = {}) => {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));

  const [rows] = await db.query(
    `
    SELECT
      bk.id,
      bk.title,
      bk.author,
      bk.category,
      bk.isbn,
      COALESCE(copy_stats.copy_count, bk.quantity, 0) AS copy_count,
      COALESCE(copy_stats.available_count, bk.available, 0) AS available_count,
      COALESCE(loan_stats.loan_count, 0) AS loan_count,
      COALESCE(loan_stats.active_loans, 0) AS active_loans,
      COALESCE(hold_stats.active_holds, 0) AS active_holds,
      ROUND(
        COALESCE(loan_stats.loan_count, 0) /
        GREATEST(COALESCE(copy_stats.copy_count, bk.quantity, 1), 1),
        2
      ) AS turnover_ratio
    FROM books bk
    LEFT JOIN (
      SELECT
        book_id,
        COUNT(*) AS copy_count,
        SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) AS available_count
      FROM book_copies
      GROUP BY book_id
    ) copy_stats ON copy_stats.book_id = bk.id
    LEFT JOIN (
      SELECT
        book_id,
        COUNT(*) AS loan_count,
        SUM(CASE WHEN status IN ('Issued', 'ISSUED', 'OVERDUE') THEN 1 ELSE 0 END) AS active_loans
      FROM borrowings
      GROUP BY book_id
    ) loan_stats ON loan_stats.book_id = bk.id
    LEFT JOIN (
      SELECT
        book_id,
        COUNT(*) AS active_holds
      FROM reservations
      WHERE status IN ('QUEUED', 'READY')
      GROUP BY book_id
    ) hold_stats ON hold_stats.book_id = bk.id
    WHERE bk.deleted_at IS NULL
    ORDER BY loan_count DESC, turnover_ratio DESC, active_holds DESC
    LIMIT ?
    `,
    [safeLimit],
  );

  const items = rows.map((row) => ({
    ...row,
    copy_count: Number(row.copy_count || 0),
    available_count: Number(row.available_count || 0),
    loan_count: Number(row.loan_count || 0),
    active_loans: Number(row.active_loans || 0),
    active_holds: Number(row.active_holds || 0),
    turnover_ratio: Number(row.turnover_ratio || 0),
  }));

  const totalLoans = items.reduce((sum, i) => sum + i.loan_count, 0);
  const totalCopies = items.reduce((sum, i) => sum + i.copy_count, 0);

  return {
    items,
    overall_turnover_ratio:
      totalCopies > 0 ? Number((totalLoans / totalCopies).toFixed(2)) : 0,
  };
};

/**
 * Dead-stock / zero-circulation report for books unborrowed in the last N months.
 */
exports.getDeadStockAnalytics = async ({ months = 12, limit = 50 } = {}) => {
  const safeMonths = Math.min(120, Math.max(1, Number(months) || 12));
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const [rows] = await db.query(
    `
    SELECT
      bk.id,
      bk.title,
      bk.author,
      bk.category,
      bk.isbn,
      bk.quantity,
      bk.available,
      COALESCE(copy_stats.copy_count, bk.quantity, 0) AS copy_count,
      COUNT(br.id) AS total_borrowings,
      MAX(br.issue_date) AS last_borrowed_at
    FROM books bk
    LEFT JOIN (
      SELECT book_id, COUNT(*) AS copy_count
      FROM book_copies
      GROUP BY book_id
    ) copy_stats ON copy_stats.book_id = bk.id
    LEFT JOIN borrowings br ON br.book_id = bk.id
    WHERE bk.deleted_at IS NULL
    GROUP BY bk.id, bk.title, bk.author, bk.category, bk.isbn, bk.quantity, bk.available, copy_stats.copy_count
    HAVING MAX(br.issue_date) IS NULL
        OR MAX(br.issue_date) < DATE_SUB(CURDATE(), INTERVAL ? MONTH)
    ORDER BY (MAX(br.issue_date) IS NULL) DESC, MAX(br.issue_date) ASC, bk.id ASC
    LIMIT ?
    `,
    [safeMonths, safeLimit],
  );

  return {
    lookback_months: safeMonths,
    items: rows.map((row) => ({
      ...row,
      quantity: Number(row.quantity || 0),
      available: Number(row.available || 0),
      copy_count: Number(row.copy_count || 0),
      total_borrowings: Number(row.total_borrowings || 0),
      last_borrowed_at: row.last_borrowed_at
        ? formatDateOnly(row.last_borrowed_at)
        : null,
    })),
  };
};

/**
 * Daily cash-register / payment reconciliation report grouped by method and cashier.
 */
exports.getReconciliationAnalytics = async ({ date, from, to } = {}) => {
  const where = ["p.status = 'SUCCEEDED'"];
  const params = [];

  if (date) {
    where.push("DATE(p.paid_at) = ?");
    params.push(date);
  } else if (from || to) {
    if (from) {
      where.push("DATE(p.paid_at) >= ?");
      params.push(from);
    }
    if (to) {
      where.push("DATE(p.paid_at) <= ?");
      params.push(to);
    }
  } else {
    where.push("DATE(p.paid_at) = CURDATE()");
  }

  const whereSql = `WHERE ${where.join(" AND ")}`;

  const [byMethodRows] = await db.query(
    `
    SELECT
      p.method,
      COUNT(*) AS transaction_count,
      COALESCE(SUM(p.amount_paise), 0) AS total_paise
    FROM payments p
    ${whereSql}
    GROUP BY p.method
    ORDER BY total_paise DESC, p.method ASC
    `,
    params,
  );

  const [byCashierRows] = await db.query(
    `
    SELECT
      p.collected_by_user_id,
      COALESCE(u.full_name, 'System / Unassigned') AS collector_name,
      p.method,
      COUNT(*) AS transaction_count,
      COALESCE(SUM(p.amount_paise), 0) AS total_paise
    FROM payments p
    LEFT JOIN users u ON u.id = p.collected_by_user_id
    ${whereSql}
    GROUP BY p.collected_by_user_id, u.full_name, p.method
    ORDER BY total_paise DESC
    `,
    params,
  );

  const byMethod = byMethodRows.map((r) => ({
    method: r.method,
    transaction_count: Number(r.transaction_count || 0),
    total_paise: Number(r.total_paise || 0),
  }));

  const byCashier = byCashierRows.map((r) => ({
    collected_by_user_id: r.collected_by_user_id,
    collector_name: r.collector_name,
    method: r.method,
    transaction_count: Number(r.transaction_count || 0),
    total_paise: Number(r.total_paise || 0),
  }));

  const grandTotalPaise = byMethod.reduce((sum, r) => sum + r.total_paise, 0);
  const totalTransactions = byMethod.reduce(
    (sum, r) => sum + r.transaction_count,
    0,
  );

  return {
    period: {
      date: date || null,
      from: from || null,
      to: to || null,
    },
    total_transactions: totalTransactions,
    grand_total_paise: grandTotalPaise,
    by_method: byMethod,
    by_cashier: byCashier,
  };
};

/**
 * Unpaid fines receivables aging report (0-30, 31-60, 61-90, 90+ days).
 */
exports.getAgingAnalytics = async () => {
  const [rows] = await db.query(`
    SELECT
      CASE
        WHEN DATEDIFF(CURDATE(), DATE(created_at)) <= 30 THEN '0-30'
        WHEN DATEDIFF(CURDATE(), DATE(created_at)) <= 60 THEN '31-60'
        WHEN DATEDIFF(CURDATE(), DATE(created_at)) <= 90 THEN '61-90'
        ELSE '90+'
      END AS bucket,
      COUNT(*) AS fine_count,
      COALESCE(SUM(GREATEST(assessed_paise - paid_paise - waived_paise, 0)), 0) AS outstanding_paise
    FROM fines
    WHERE status IN ('PENDING', 'PARTIAL')
      AND (assessed_paise - paid_paise - waived_paise) > 0
    GROUP BY bucket
  `);

  const orderedKeys = ["0-30", "31-60", "61-90", "90+"];
  const rowMap = new Map(rows.map((r) => [r.bucket, r]));

  const buckets = orderedKeys.map((bucket) => {
    const match = rowMap.get(bucket);
    return {
      bucket,
      fine_count: Number(match?.fine_count || 0),
      outstanding_paise: Number(match?.outstanding_paise || 0),
    };
  });

  return {
    buckets,
    total_unpaid_fines: buckets.reduce((sum, b) => sum + b.fine_count, 0),
    total_outstanding_paise: buckets.reduce(
      (sum, b) => sum + b.outstanding_paise,
      0,
    ),
  };
};

const loadExportDataset = async (type) => {
  switch (type) {
    case "books": {
      const [rows] = await db.query(`
        SELECT id, title, author, category, isbn, quantity, available, published_year
        FROM books
        WHERE deleted_at IS NULL
        ORDER BY id DESC
      `);
      return {
        title: "Catalog Inventory Report",
        sheetName: "Books",
        columns: [
          { key: "id", header: "ID", width: 8, pdfWidth: 35, align: "left" },
          { key: "title", header: "Title", width: 32, pdfWidth: 195, align: "left" },
          { key: "author", header: "Author", width: 22, pdfWidth: 135, align: "left" },
          { key: "category", header: "Category", width: 16, pdfWidth: 95, align: "left" },
          { key: "isbn", header: "ISBN", width: 18, pdfWidth: 95, align: "left" },
          { key: "quantity", header: "Total", width: 10, pdfWidth: 50, align: "right" },
          { key: "available", header: "Avail", width: 10, pdfWidth: 50, align: "right" },
          { key: "published_year", header: "Year", width: 10, pdfWidth: 45, align: "right" },
        ],
        rows: rows.map((r) => ({
          id: r.id,
          title: r.title || "-",
          author: r.author || "-",
          category: r.category || "General",
          isbn: r.isbn || "-",
          quantity: Number(r.quantity || 0),
          available: Number(r.available || 0),
          published_year: r.published_year ?? "-",
        })),
      };
    }

    case "members": {
      const [rows] = await db.query(`
        SELECT id, member_code, full_name, email, phone, membership_type, status, join_date
        FROM members
        WHERE deleted_at IS NULL
        ORDER BY id DESC
      `);
      return {
        title: "Patron Directory Report",
        sheetName: "Members",
        columns: [
          { key: "id", header: "ID", width: 8, pdfWidth: 35, align: "left" },
          { key: "member_code", header: "Member Code", width: 18, pdfWidth: 95, align: "left" },
          { key: "full_name", header: "Full Name", width: 24, pdfWidth: 140, align: "left" },
          { key: "email", header: "Email", width: 28, pdfWidth: 155, align: "left" },
          { key: "phone", header: "Phone", width: 16, pdfWidth: 80, align: "left" },
          { key: "membership_type", header: "Tier", width: 14, pdfWidth: 70, align: "left" },
          { key: "status", header: "Status", width: 12, pdfWidth: 65, align: "left" },
          { key: "join_date", header: "Joined", width: 14, pdfWidth: 70, align: "left" },
        ],
        rows: rows.map((r) => ({
          id: r.id,
          member_code: r.member_code || `MEM-${r.id}`,
          full_name: r.full_name || "-",
          email: r.email || "-",
          phone: r.phone || "-",
          membership_type: r.membership_type || "Student",
          status: r.status || "ACTIVE",
          join_date: formatDateOnly(r.join_date),
        })),
      };
    }

    case "borrowings": {
      const [rows] = await db.query(`
        SELECT
          b.id,
          bk.title AS book_title,
          bc.barcode AS copy_barcode,
          m.full_name AS member_name,
          m.member_code,
          b.issue_date,
          b.due_date,
          b.return_date,
          b.status
        FROM borrowings b
        JOIN books bk ON bk.id = b.book_id
        JOIN members m ON m.id = b.member_id
        LEFT JOIN book_copies bc ON bc.id = b.copy_id
        ORDER BY b.id DESC
      `);
      return {
        title: "Circulation Ledger Report",
        sheetName: "Borrowings",
        columns: [
          { key: "id", header: "ID", width: 8, pdfWidth: 35, align: "left" },
          { key: "book_title", header: "Book Title", width: 28, pdfWidth: 165, align: "left" },
          { key: "copy_barcode", header: "Barcode", width: 16, pdfWidth: 85, align: "left" },
          { key: "member_name", header: "Member", width: 22, pdfWidth: 125, align: "left" },
          { key: "issue_date", header: "Issued", width: 13, pdfWidth: 70, align: "left" },
          { key: "due_date", header: "Due Date", width: 13, pdfWidth: 70, align: "left" },
          { key: "return_date", header: "Returned", width: 13, pdfWidth: 70, align: "left" },
          { key: "status", header: "Status", width: 14, pdfWidth: 70, align: "left" },
        ],
        rows: rows.map((r) => ({
          id: r.id,
          book_title: r.book_title || "-",
          copy_barcode: r.copy_barcode || "-",
          member_name: r.member_name || "-",
          issue_date: formatDateOnly(r.issue_date),
          due_date: formatDateOnly(r.due_date),
          return_date: formatDateOnly(r.return_date),
          status: r.status || "-",
        })),
      };
    }

    case "fines": {
      const [rows] = await db.query(`
        SELECT
          f.id,
          m.full_name AS member_name,
          m.member_code,
          bk.title AS book_title,
          f.fine_type,
          f.assessed_paise,
          f.paid_paise,
          f.waived_paise,
          GREATEST(f.assessed_paise - f.paid_paise - f.waived_paise, 0) AS remaining_paise,
          f.status
        FROM fines f
        JOIN members m ON m.id = f.member_id
        LEFT JOIN borrowings b ON b.id = f.borrowing_id
        LEFT JOIN books bk ON bk.id = b.book_id
        ORDER BY f.id DESC
      `);
      return {
        title: "Fines & Financial Ledger Report",
        sheetName: "Fines",
        columns: [
          { key: "id", header: "ID", width: 8, pdfWidth: 35, align: "left" },
          { key: "member_name", header: "Member", width: 22, pdfWidth: 125, align: "left" },
          { key: "book_title", header: "Title", width: 26, pdfWidth: 155, align: "left" },
          { key: "fine_type", header: "Type", width: 15, pdfWidth: 85, align: "left" },
          { key: "assessed_inr", header: "Assessed (INR)", width: 15, pdfWidth: 75, align: "right" },
          { key: "paid_inr", header: "Paid (INR)", width: 14, pdfWidth: 70, align: "right" },
          { key: "waived_inr", header: "Waived (INR)", width: 14, pdfWidth: 70, align: "right" },
          { key: "remaining_inr", header: "Due (INR)", width: 14, pdfWidth: 70, align: "right" },
          { key: "status", header: "Status", width: 12, pdfWidth: 65, align: "left" },
        ],
        rows: rows.map((r) => ({
          id: r.id,
          member_name: r.member_name || "-",
          book_title: r.book_title || "-",
          fine_type: r.fine_type || "LATE_RETURN",
          assessed_inr: paiseToRupeesStr(r.assessed_paise),
          paid_inr: paiseToRupeesStr(r.paid_paise),
          waived_inr: paiseToRupeesStr(r.waived_paise),
          remaining_inr: paiseToRupeesStr(r.remaining_paise),
          status: r.status || "PENDING",
        })),
      };
    }

    default:
      throw new AppError(
        "Export type must be one of: books, members, borrowings, fines",
        400,
        { code: "INVALID_EXPORT_TYPE" },
      );
  }
};

/**
 * Generate a styled ExcelJS .xlsx workbook buffer with formula-injection sanitization.
 */
exports.generateExcelExport = async (type) => {
  const dataset = await loadExportDataset(type);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Librarium";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(dataset.sheetName, {
    views: [{ state: "frozen", ySplit: 3 }],
  });

  // Title & timestamp rows
  sheet.mergeCells(1, 1, 1, dataset.columns.length);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = sanitizeCsvCell(`Librarium — ${dataset.title}`);
  titleCell.font = { bold: true, size: 13, color: { argb: "FF0F172A" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(1).height = 24;

  sheet.mergeCells(2, 1, 2, dataset.columns.length);
  const metaCell = sheet.getCell(2, 1);
  metaCell.value = sanitizeCsvCell(
    `Generated: ${new Date().toISOString().replace("T", " ").slice(0, 19)} UTC  |  Total Records: ${dataset.rows.length}`,
  );
  metaCell.font = { size: 9, color: { argb: "FF475569" } };
  sheet.getRow(2).height = 18;

  // Column widths & header row (Row 3)
  dataset.columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = col.width;
  });

  const headerRow = sheet.getRow(3);
  headerRow.height = 22;
  dataset.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = sanitizeCsvCell(col.header);
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E293B" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: col.align === "right" ? "right" : "left",
    };
  });

  // Data rows
  dataset.rows.forEach((rowObj, rIdx) => {
    const row = sheet.getRow(4 + rIdx);
    dataset.columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = sanitizeCsvCell(rowObj[col.key]);
      cell.font = { size: 10, color: { argb: "FF0F172A" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: col.align === "right" ? "right" : "left",
      };
      if (rIdx % 2 === 1) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
    });
  });

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(rawBuffer),
    filename: `librarium-${type}-export.xlsx`,
  };
};

/**
 * Generate an institutional PDF report buffer via PDFKit with header, table, and page footers.
 */
exports.generatePdfExport = async (type) => {
  const dataset = await loadExportDataset(type);
  const [settingsRows] = await db.query("SELECT * FROM settings LIMIT 1");
  const settings = settingsRows[0] || {};
  const libraryName = settings.library_name || "Librarium Institutional Library";
  const generatedStr = new Date().toISOString().replace("T", " ").slice(0, 19);

  const buffer = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 36,
      bufferPages: true,
    });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const startX = 36;
    const usableWidth = doc.page.width - 72;
    const totalSpecified = dataset.columns.reduce((s, c) => s + c.pdfWidth, 0);
    const scale = usableWidth / totalSpecified;
    const colWidths = dataset.columns.map((c) => Math.floor(c.pdfWidth * scale));

    const drawPageHeader = () => {
      doc
        .font("Helvetica-Bold")
        .fontSize(14)
        .fillColor("#0F172A")
        .text(libraryName, startX, 28);

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#475569")
        .text(
          `${dataset.title}  |  Generated: ${generatedStr} UTC  |  Records: ${dataset.rows.length}`,
          startX,
          46,
        );

      doc
        .moveTo(startX, 62)
        .lineTo(startX + usableWidth, 62)
        .lineWidth(1)
        .strokeColor("#CBD5E1")
        .stroke();
    };

    const drawTableHeader = (yPos) => {
      doc.rect(startX, yPos, usableWidth, 22).fill("#1E293B");
      let x = startX;
      dataset.columns.forEach((col, i) => {
        doc
          .font("Helvetica-Bold")
          .fontSize(8)
          .fillColor("#FFFFFF")
          .text(col.header, x + 4, yPos + 7, {
            width: colWidths[i] - 8,
            align: col.align === "right" ? "right" : "left",
            ellipsis: true,
          });
        x += colWidths[i];
      });
      return yPos + 22;
    };

    drawPageHeader();
    let y = drawTableHeader(72);
    const maxY = doc.page.height - 54;
    const rowHeight = 20;

    if (dataset.rows.length === 0) {
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#64748B")
        .text("No records matched this report.", startX, y + 16);
    } else {
      dataset.rows.forEach((rowObj, idx) => {
        if (y + rowHeight > maxY) {
          doc.addPage();
          drawPageHeader();
          y = drawTableHeader(72);
        }

        if (idx % 2 === 1) {
          doc.rect(startX, y, usableWidth, rowHeight).fill("#F8FAFC");
        }

        let x = startX;
        dataset.columns.forEach((col, cIdx) => {
          const textVal = String(rowObj[col.key] ?? "-");
          doc
            .font("Helvetica")
            .fontSize(8)
            .fillColor("#0F172A")
            .text(textVal, x + 4, y + 6, {
              width: colWidths[cIdx] - 8,
              align: col.align === "right" ? "right" : "left",
              lineBreak: false,
              ellipsis: true,
            });
          x += colWidths[cIdx];
        });

        doc
          .moveTo(startX, y + rowHeight)
          .lineTo(startX + usableWidth, y + rowHeight)
          .lineWidth(0.4)
          .strokeColor("#E2E8F0")
          .stroke();

        y += rowHeight;
      });
    }

    // Page numbers across all buffered pages
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#64748B")
        .text(
          `${libraryName} — ${dataset.title}    |    Page ${i + 1} of ${range.count}`,
          startX,
          doc.page.height - 30,
          { width: usableWidth, align: "center" },
        );
    }

    doc.end();
  });

  return {
    buffer,
    filename: `librarium-${type}-report.pdf`,
  };
};
