import { getZonedParts } from './datetime.js';

export const TEAL = [0.0, 0.52, 0.52];
export const INK = [0.15, 0.17, 0.2];
export const MUTED = [0.4, 0.43, 0.48];
export const PAGE_W = 612;
export const MARGIN = 48;
export const CONTENT_W = PAGE_W - MARGIN * 2;

/** Helvetica Type1 only supports WinAnsi — strip/replace Unicode punctuation. */
export function pdfText(str) {
  return String(str ?? '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, '');
}

function esc(str) {
  return pdfText(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function formatGeneratedPdf() {
  const p = getZonedParts(new Date());
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(p.month)}/${pad(p.day)}/${p.year}, ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

export class PdfBuilder {
  constructor() {
    this.ops = [];
    this.y = 756;
  }

  fillRect(x, y, w, h, r, g, b) {
    this.ops.push(`${r} ${g} ${b} rg ${x} ${y} ${w} ${h} re f`);
  }

  strokeRect(x, y, w, h, gray = 0.82) {
    this.ops.push(`${gray} G ${x} ${y} ${w} ${h} re S`);
  }

  text(str, x, y, size = 10, rgb = INK) {
    const [r, g, b] = rgb;
    this.ops.push(`BT /F1 ${size} Tf ${r} ${g} ${b} rg 1 0 0 1 ${x} ${y} Tm (${esc(str)}) Tj ET`);
  }

  textWhite(str, x, y, size = 10) {
    this.text(str, x, y, size, [1, 1, 1]);
  }

  line(x1, y1, x2, y2, gray = 0.88) {
    this.ops.push(`${gray} G ${x1} ${y1} m ${x2} ${y2} l S`);
  }

  gap(h = 14) {
    this.y -= h;
  }

  sectionTitle(title) {
    this.gap(12);
    this.fillRect(MARGIN, this.y - 5, CONTENT_W, 20, ...TEAL);
    this.textWhite(title, MARGIN + 10, this.y + 6, 10);
    this.gap(24);
  }

  metaRow(label, value, y) {
    this.text(label, MARGIN + 12, y, 8, MUTED);
    this.text(value, MARGIN + 118, y, 9, INK);
  }

  tableHeader(_cols, labels, widths) {
    this.fillRect(MARGIN, this.y - 5, CONTENT_W, 18, ...TEAL);
    let x = MARGIN + 8;
    labels.forEach((label, i) => {
      this.textWhite(label, x, this.y + 5, 8);
      x += widths[i];
    });
    this.gap(20);
  }

  tableRow(_cols, vals, widths, shaded = false) {
    const rowY = this.y;
    if (shaded) this.fillRect(MARGIN, rowY - 6, CONTENT_W, 15, 0.97, 0.98, 0.99);
    let x = MARGIN + 8;
    vals.forEach((v, i) => {
      const colW = widths[i] - 10;
      const val = pdfText(v);
      const clipped = val.length > Math.floor(colW / 4.5) ? `${val.slice(0, Math.floor(colW / 4.5) - 1)}...` : val;
      this.text(clipped, x, rowY + 4, 8);
      x += widths[i];
    });
    this.gap(15);
  }

  build() {
    const stream = `${this.ops.join('\n')}\n`;
    const streamLen = Buffer.byteLength(stream, 'utf8');
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${streamLen} >>\nstream\n${stream}\nendstream`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach((obj, idx) => {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += `${idx + 1} 0 obj\n${obj}\nendobj\n`;
    });
    const xrefPos = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    return Buffer.from(pdf, 'utf8');
  }
}
