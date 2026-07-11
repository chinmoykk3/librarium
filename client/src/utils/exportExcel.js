import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

export const exportExcel = (reports) => {
  const data = [
    {
      Books: reports.totalBooks,
      Members: reports.totalMembers,
      Issued: reports.issuedBooks,
      Returned: reports.returnedBooks,
      Overdue: reports.overdueBooks,
      Categories: reports.totalCategories,
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(data);

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "Reports");

  const excelBuffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  });

  const blob = new Blob([excelBuffer], {
    type: "application/octet-stream",
  });

  saveAs(blob, "Library_Report.xlsx");
};
