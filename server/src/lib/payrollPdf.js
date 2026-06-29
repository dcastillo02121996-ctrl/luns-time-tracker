import { calcEntryHours } from './timeCalc.js';
import { aggregateTimeEntries, formatHoursMinutes } from './timeReport.js';
import {
  formatCentralDayShort,
  formatCentralTimeWithSeconds,
  formatCentralPayPeriod,
  parseCentralDateInput,
  TIMEZONE_LABEL,
} from './datetime.js';
import {
  PdfBuilder,
  pdfText,
  TEAL,
  INK,
  MUTED,
  PAGE_W,
  MARGIN,
  CONTENT_W,
  formatGeneratedPdf,
} from './pdfBuilder.js';

export function buildPayrollPdf(report) {
  const { user, weekStart, weekEnd, entries } = report;
  const { daily, totals } = aggregateTimeEntries(entries || [], { period: 'week' });
  const pdf = new PdfBuilder();

  // Top banner
  pdf.fillRect(0, 748, PAGE_W, 44, ...TEAL);
  pdf.textWhite('PROJECT X', MARGIN, 772, 18);
  pdf.textWhite('Weekly Payroll and Daily Detail Report', MARGIN, 756, 10);
  pdf.textWhite(pdfText(TIMEZONE_LABEL), PAGE_W - MARGIN - 120, 756, 8);
  pdf.y = 728;

  // Employee / period info box
  const boxTop = pdf.y;
  pdf.fillRect(MARGIN, boxTop - 78, CONTENT_W, 80, 0.97, 0.98, 0.99);
  pdf.strokeRect(MARGIN, boxTop - 78, CONTENT_W, 80, 0.82);
  const payPeriod = pdfText(formatCentralPayPeriod(new Date(weekStart), new Date(weekEnd)));
  pdf.metaRow('Pay period:', payPeriod, boxTop - 18);
  pdf.metaRow('Employee:', user?.name || '-', boxTop - 34);
  pdf.metaRow('Account:', user?.email || '-', boxTop - 50);
  pdf.metaRow('Generated:', formatGeneratedPdf(), boxTop - 66);
  pdf.y = boxTop - 92;

  // Payroll summary
  pdf.sectionTitle('Payroll Summary');
  const sumWidths = [320, 168];
  pdf.tableHeader([MARGIN + 8, MARGIN + 328], ['Metric', 'Value'], sumWidths);
  const summaryRows = [
    ['Total paid hours (week)', totals.paidLabel],
    ['Overtime (week)', formatHoursMinutes(totals.overtime)],
    ['Completed shifts', String(totals.completedShifts)],
    ['Total break time', formatHoursMinutes(totals.breakHours)],
    ['Total lunch time', formatHoursMinutes(totals.lunchHours)],
  ];
  summaryRows.forEach(([metric, value], i) => {
    pdf.tableRow([MARGIN + 8, MARGIN + 328], [metric, value], sumWidths, i % 2 === 0);
  });
  pdf.gap(6);

  // Daily totals
  pdf.sectionTitle('Daily Totals (Week)');
  const dayWidths = [180, 150, 158];
  pdf.tableHeader([MARGIN + 8, MARGIN + 188, MARGIN + 338], ['Day', 'Paid Hours', 'Daily OT'], dayWidths);
  if (daily.length === 0) {
    pdf.text('No shifts recorded this week.', MARGIN + 10, pdf.y, 9, MUTED);
    pdf.gap(18);
  } else {
    daily.forEach((d, i) => {
      const dayLabel = pdfText(formatCentralDayShort(parseCentralDateInput(d.date)));
      pdf.tableRow(
        [MARGIN + 8, MARGIN + 188, MARGIN + 338],
        [dayLabel, d.paidLabel, d.otLabel],
        dayWidths,
        i % 2 === 0,
      );
    });
  }
  pdf.gap(6);

  // Shift detail
  pdf.sectionTitle('Shift Detail');
  const shiftWidths = [72, 88, 88, 72, 168];
  pdf.tableHeader(
    [MARGIN + 8, MARGIN + 80, MARGIN + 168, MARGIN + 256, MARGIN + 328],
    ['Date', 'Clock In', 'Clock Out', 'Paid Hrs', 'Notes'],
    shiftWidths,
  );

  const sorted = [...(entries || [])].sort((a, b) => new Date(a.clockIn) - new Date(b.clockIn));
  if (!sorted.length) {
    pdf.text('No shift records for this pay period.', MARGIN + 10, pdf.y, 9, MUTED);
    pdf.gap(18);
  } else {
    sorted.forEach((e, i) => {
      const hrs = calcEntryHours(e);
      const note = pdfText((e.note || '').replace(/\n/g, '; ')) || '-';
      pdf.tableRow(
        [MARGIN + 8, MARGIN + 80, MARGIN + 168, MARGIN + 256, MARGIN + 328],
        [
          pdfText(formatCentralDayShort(e.clockIn)),
          pdfText(formatCentralTimeWithSeconds(e.clockIn)),
          e.clockOut ? pdfText(formatCentralTimeWithSeconds(e.clockOut)) : 'Active',
          formatHoursMinutes(hrs),
          note,
        ],
        shiftWidths,
        i % 2 === 0,
      );
    });
  }

  pdf.gap(16);
  pdf.line(MARGIN, pdf.y, MARGIN + CONTENT_W, pdf.y, 0.75);
  pdf.gap(12);
  pdf.text(
    'Paid hours exclude approved break and lunch time. LUNS - internal payroll record.',
    MARGIN,
    pdf.y,
    8,
    MUTED,
  );

  return pdf.build();
}
