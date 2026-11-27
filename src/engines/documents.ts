/**
 * Documents to PDF on the phone, with the system's own print engine (expo-print → Android
 * WebView / iOS WKWebView). Word .docx is read with mammoth, spreadsheets with SheetJS; both
 * are pure JavaScript, so nothing leaves the phone.
 */
import * as Print from 'expo-print';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { ToolInputError } from './pdf';

/** Thrown when a file or option can only be handled by the FlipMyFile server. */
export class NeedsServer extends Error {
  constructor(reason = 'This option runs on the FlipMyFile server.') {
    super(reason);
  }
}

const A4 = { width: 595, height: 842 };

const PAGE_CSS = `
  @page { margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, "Segoe UI", Arial, sans-serif; font-size: 11pt; line-height: 1.45; color: #171717; }
  h1, h2, h3, h4 { line-height: 1.2; margin: 1em 0 .4em; }
  p { margin: 0 0 .6em; }
  img { max-width: 100%; height: auto; }
  table { border-collapse: collapse; width: 100%; margin: 0 0 1em; font-size: 9.5pt; }
  td, th { border: 1px solid #d4d4d8; padding: 4px 6px; vertical-align: top; }
  th { background: #f4f4f5; }
  .sheet-title { font-size: 13pt; font-weight: 700; margin: 0 0 .5em; }
  .sheet + .sheet { page-break-before: always; }
`;

const wrap = (body: string, title = 'Document') =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${PAGE_CSS}</style></head><body>${body}</body></html>`;

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Render HTML to a PDF file; returns its temporary uri. */
export async function htmlToPdfFile(html: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html, ...A4 });
  return uri;
}

/** .docx → HTML (text, headings, lists, tables and images; Word's exact layout is approximated). */
export async function docxToHtml(bytes: Uint8Array, title: string): Promise<string> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  try {
    const { value } = await mammoth.convertToHtml({ arrayBuffer: buffer });
    if (!value.trim()) throw new ToolInputError('This document looks empty.');
    return wrap(value, title);
  } catch (err) {
    if (err instanceof ToolInputError) throw err;
    throw new ToolInputError('This Word file could not be read. Is it a .docx document?');
  }
}

/** Spreadsheet (xlsx, xls, ods, csv) → HTML tables, one sheet per page. */
export function sheetToHtml(bytes: Uint8Array, title: string): string {
  let book: XLSX.WorkBook;
  try {
    book = XLSX.read(bytes, { type: 'array', cellDates: true, cellStyles: false });
  } catch {
    throw new ToolInputError('This spreadsheet could not be read.');
  }
  const sheets = book.SheetNames.map((name) => {
    const sheet = book.Sheets[name]!;
    if (!sheet['!ref']) return '';
    const table = XLSX.utils.sheet_to_html(sheet, { header: '', footer: '' });
    return `<section class="sheet">${book.SheetNames.length > 1 ? `<div class="sheet-title">${escapeHtml(name)}</div>` : ''}${table}</section>`;
  }).filter(Boolean);
  if (sheets.length === 0) throw new ToolInputError('This spreadsheet has no cells with data.');
  return wrap(sheets.join(''), title);
}

/** A web page or pasted HTML → printable HTML. Pages keep loading their images/CSS from their site. */
export async function webToHtml(source: string, url: string | undefined, html: string | undefined): Promise<string> {
  if (source === 'html') {
    if (!html?.trim()) throw new ToolInputError('Paste some HTML first.');
    return /<html[\s>]/i.test(html) ? html : wrap(html, 'Page');
  }
  const target = (url ?? '').trim();
  if (!/^https?:\/\/\S+$/i.test(target)) throw new ToolInputError('Enter a full web address, like https://example.com.');
  let page: string;
  try {
    const res = await fetch(target, { headers: { Accept: 'text/html' } });
    if (!res.ok) throw new ToolInputError(`That page answered with an error (${res.status}).`);
    page = await res.text();
  } catch (err) {
    if (err instanceof ToolInputError) throw err;
    throw new ToolInputError('Couldn’t open that page. Check the address and your connection.');
  }
  // Resolve the page's relative links (images, stylesheets) against its own address; drop scripts.
  const base = `<base href="${escapeHtml(target)}">`;
  const cleaned = page.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  return /<head[^>]*>/i.test(cleaned) ? cleaned.replace(/<head([^>]*)>/i, `<head$1>${base}`) : base + cleaned;
}

/** Recognised text of each page → Markdown (page headings, paragraphs kept). */
export function pagesToMarkdown(pages: string[], title: string): string {
  const body = pages
    .map((text, i) => {
      const paras = text
        .split(/\n{2,}/)
        .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
        .filter(Boolean);
      return [`## Page ${i + 1}`, '', ...paras.flatMap((p) => [p, ''])].join('\n');
    })
    .join('\n');
  return `# ${title}\n\n${body}`.trim() + '\n';
}
