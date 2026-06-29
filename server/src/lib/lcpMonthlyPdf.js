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
import { TIMEZONE_LABEL } from './datetime.js';

function money(n) {
  return `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export function buildLcpMonthlyPdf(report) {
  const { monthLabel, previousMonthLabel, current, previous, deltas, deltaLabels, narrative, trend } = report;
  const pdf = new PdfBuilder();

  pdf.fillRect(0, 748, PAGE_W, 44, ...TEAL);
  pdf.textWhite('LUNS LCP', MARGIN, 772, 18);
  pdf.textWhite('Monthly Performance Report', MARGIN, 756, 10);
  pdf.textWhite(pdfText(TIMEZONE_LABEL), PAGE_W - MARGIN - 120, 756, 8);
  pdf.y = 728;

  const boxTop = pdf.y;
  pdf.fillRect(MARGIN, boxTop - 62, CONTENT_W, 64, 0.97, 0.98, 0.99);
  pdf.strokeRect(MARGIN, boxTop - 62, CONTENT_W, 64, 0.82);
  pdf.metaRow('Report month:', pdfText(monthLabel), boxTop - 18);
  pdf.metaRow('Compare to:', pdfText(previousMonthLabel), boxTop - 34);
  pdf.metaRow('Generated:', formatGeneratedPdf(), boxTop - 50);
  pdf.y = boxTop - 76;

  pdf.sectionTitle('Executive Summary');
  const wrapNarrative = pdfText(narrative);
  pdf.text(wrapNarrative.slice(0, 200), MARGIN + 8, pdf.y, 9);
  pdf.gap(28);

  pdf.sectionTitle(`${monthLabel} vs ${previousMonthLabel}`);
  const cmpWidths = [220, 120, 148];
  pdf.tableHeader([MARGIN + 8, MARGIN + 228, MARGIN + 348], ['Metric', 'This month', 'Change'], cmpWidths);
  const cmpRows = [
    ['Active clients (paid)', String(current.activeClients), deltaLabels.activeClients],
    ['Gross MRR', money(current.grossMrr), deltaLabels.grossMrr],
    ['New signups', String(current.newSignups), deltaLabels.newSignups],
    ['Cancellations', String(current.churned), deltaLabels.churned],
    ['Setup fees (new)', money(current.setupFees), '-'],
    ['Affiliate accrual', money(current.affiliateAccrued), '-'],
    ['Affiliate paid', money(current.affiliatePaid), '-'],
    ['Net MRR (after accrual)', money(current.netMrr), deltaLabels.netMrr],
  ];
  cmpRows.forEach(([metric, value, change], i) => {
    pdf.tableRow([MARGIN + 8, MARGIN + 228, MARGIN + 348], [metric, value, change], cmpWidths, i % 2 === 0);
  });
  pdf.gap(8);

  pdf.sectionTitle('6-Month Trend');
  const trendWidths = [88, 88, 88, 88, 88];
  pdf.tableHeader(
    [MARGIN + 8, MARGIN + 96, MARGIN + 184, MARGIN + 272, MARGIN + 360],
    ['Month', 'MRR', 'Active', 'Signups', 'Churn'],
    trendWidths,
  );
  (trend || []).forEach((row, i) => {
    pdf.tableRow(
      [MARGIN + 8, MARGIN + 96, MARGIN + 184, MARGIN + 272, MARGIN + 360],
      [row.month, money(row.grossMrr), String(row.activeClients), String(row.newSignups), String(row.churned)],
      trendWidths,
      i % 2 === 0,
    );
  });

  pdf.gap(16);
  pdf.line(MARGIN, pdf.y, MARGIN + CONTENT_W, pdf.y, 0.75);
  pdf.gap(12);
  pdf.text(
    'LCP Financials — Column 2. MRR from active subscriptions; commissions from affiliate ledger.',
    MARGIN,
    pdf.y,
    8,
    MUTED,
  );

  return pdf.build();
}
