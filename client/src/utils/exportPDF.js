import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export const exportPDF = (reports) => {
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text("Librarium Report", 14, 20);

  autoTable(doc, {
    startY: 30,
    head: [["Metric", "Value"]],
    body: [
      ["Books", reports.totalBooks],
      ["Members", reports.totalMembers],
      ["Issued", reports.issuedBooks],
      ["Returned", reports.returnedBooks],
      ["Overdue", reports.overdueBooks],
      ["Categories", reports.totalCategories],
    ],
  });

  doc.save("Library_Report.pdf");
};
