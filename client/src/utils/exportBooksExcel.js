import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

export function exportBooksExcel(books) {
  const data = books.map((book) => ({
    Title: book.title,
    Author: book.author,
    Category: book.category,
    ISBN: book.isbn,
    Quantity: book.quantity,
    Available: book.available,
    Year: book.published_year,
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "Books");

  const excelBuffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  });

  const file = new Blob([excelBuffer], {
    type: "application/octet-stream",
  });

  saveAs(file, `Librarium_Books_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
