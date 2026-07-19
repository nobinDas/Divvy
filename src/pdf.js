import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatUSD, fmtDate } from './money.js';
import { blobToDataURL } from './images.js';
import { payersLabel, splitLabel } from './pdfLabels.js';

export async function buildTripPdf({
  trip,
  expenses,
  totals,
  transfers,
  includeReceipts,
  receipts,
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 48;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(trip.name, margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90);
  const dates = expenses.map((e) => e.date).sort();
  const range =
    dates.length > 0
      ? `${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}`
      : 'No expenses yet';
  doc.text(`Dates: ${range}`, margin, y);
  y += 14;
  doc.text(`Participants: ${trip.participants.join(', ')}`, margin, y, {
    maxWidth: pageW - margin * 2,
  });
  y += 22;
  doc.setTextColor(0);

  // Expense table
  const totalCents = expenses.reduce((sum, e) => sum + e.amountCents, 0);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Date', 'Title', 'Amount', 'Paid by', 'Split']],
    body: expenses.map((e) => [
      fmtDate(e.date),
      e.description ? `${e.title}\n${e.description}` : e.title,
      formatUSD(e.amountCents),
      payersLabel(e),
      splitLabel(e, trip.participants.length),
    ]),
    foot: [['', 'Total', formatUSD(totalCents), '', '']],
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [31, 31, 31] },
    footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'right' } },
  });
  y = doc.lastAutoTable.finalY + 26;

  // Per-person totals
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Balances', margin, y);
  y += 8;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Person', 'Paid', 'Share', 'Net balance']],
    body: totals.map((t) => [
      t.name,
      formatUSD(t.paid),
      formatUSD(t.share),
      `${t.net > 0 ? '+' : ''}${formatUSD(t.net)}`,
    ]),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [31, 31, 31] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const t = totals[data.row.index];
        data.cell.styles.textColor =
          t.net > 0 ? [21, 128, 61] : t.net < 0 ? [185, 28, 28] : [90, 90, 90];
      }
    },
  });
  y = doc.lastAutoTable.finalY + 26;

  // Settlement
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Settle up', margin, y);
  y += 8;
  if (transfers.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Everyone is settled — no payments needed.', margin, y + 12);
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['From', 'To', 'Amount']],
      body: transfers.map((t) => [t.from, t.to, formatUSD(t.cents)]),
      styles: { fontSize: 10, cellPadding: 5 },
      headStyles: { fillColor: [31, 31, 31] },
      columnStyles: { 2: { halign: 'right' } },
    });
  }

  // Optional receipt thumbnails
  if (includeReceipts && receipts.length > 0) {
    doc.addPage();
    let ry = 48;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('Receipts', margin, ry);
    ry += 16;
    for (const r of receipts) {
      const dataUrl = await blobToDataURL(r.thumb);
      const props = doc.getImageProperties(dataUrl);
      const w = 140;
      const h = (props.height / props.width) * w;
      if (ry + h + 30 > doc.internal.pageSize.getHeight() - margin) {
        doc.addPage();
        ry = 48;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(r.label, margin, ry + 10);
      doc.addImage(dataUrl, 'JPEG', margin, ry + 16, w, h);
      ry += h + 34;
    }
  }

  return doc;
}

export async function shareOrDownloadPdf(doc, filename) {
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled';
      // fall through to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
