import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

/**
 * PDF tools that run entirely on the phone, on bytes in and bytes out (pdf-lib, pure JS).
 * Nothing here touches files or React Native, so it is tested in Node.
 */

export interface OutFile {
  name: string;
  bytes: Uint8Array;
}

export class ToolInputError extends Error {}

/** `1-3,5` → 1-based pages in order (strict: a bad part is an error, as on the website). */
export function parsePages(spec: string, pageCount: number): number[] {
  const pages: number[] = [];
  for (const raw of spec.split(',')) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) throw new ToolInputError(`"${part}" isn't a page or range. Use numbers like 1-3,5.`);
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
      throw new ToolInputError(`Page ${Math.max(start, end)} doesn't exist: this PDF has ${pageCount} page${pageCount === 1 ? '' : 's'}.`);
    }
    const step = start <= end ? 1 : -1;
    for (let p = start; step > 0 ? p <= end : p >= end; p += step) pages.push(p);
  }
  if (pages.length === 0) throw new ToolInputError('Enter the pages, e.g. 1-3,5.');
  return pages;
}

/** Ranges kept as groups: `1-3,5` → [[1,2,3],[5]]. */
function parseGroups(spec: string, pageCount: number): number[][] {
  return spec
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((part) => parsePages(part, pageCount));
}

export const load = (bytes: Uint8Array) =>
  PDFDocument.load(bytes, { ignoreEncryption: false }).catch((err: Error) => {
    if (/encrypt/i.test(err.message)) throw new ToolInputError('This PDF is password-protected. Unlock it first.');
    throw new ToolInputError('This file is not a readable PDF.');
  });

const save = (doc: PDFDocument) => doc.save({ useObjectStreams: true });

async function pick(src: PDFDocument, pages: number[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  copied.forEach((page) => out.addPage(page));
  return save(out);
}

export async function merge(pdfs: Uint8Array[]): Promise<Uint8Array> {
  if (pdfs.length < 2) throw new ToolInputError('Add at least two PDFs to merge.');
  const out = await PDFDocument.create();
  for (const bytes of pdfs) {
    const src = await load(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return save(out);
}

export async function split(bytes: Uint8Array, opts: { mode?: string; ranges?: string; pages?: string }, base = 'document'): Promise<OutFile[]> {
  const src = await load(bytes);
  const count = src.getPageCount();
  const mode = opts.mode ?? 'all';
  if (mode === 'all') {
    return Promise.all(src.getPageIndices().map(async (i) => ({ name: `${base}-page-${i + 1}.pdf`, bytes: await pick(src, [i + 1]) })));
  }
  if (mode === 'ranges') {
    const groups = parseGroups(opts.ranges ?? '', count);
    return Promise.all(groups.map(async (g, i) => ({ name: `${base}-part-${i + 1}.pdf`, bytes: await pick(src, g) })));
  }
  const pages = parsePages(opts.pages ?? '', count);
  return [{ name: `${base}-selected.pdf`, bytes: await pick(src, pages) }];
}

export async function extractPages(bytes: Uint8Array, opts: { selectionMode?: string; pages?: string }, base = 'document'): Promise<OutFile[]> {
  const src = await load(bytes);
  const pages = parsePages(opts.pages ?? '', src.getPageCount());
  if (opts.selectionMode === 'individual') {
    return Promise.all(pages.map(async (p) => ({ name: `${base}-page-${p}.pdf`, bytes: await pick(src, [p]) })));
  }
  return [{ name: `${base}-extracted.pdf`, bytes: await pick(src, pages) }];
}

export async function removePages(bytes: Uint8Array, opts: { pages?: string }): Promise<Uint8Array> {
  const src = await load(bytes);
  const count = src.getPageCount();
  const drop = new Set(parsePages(opts.pages ?? '', count));
  const keep = src.getPageIndices().map((i) => i + 1).filter((p) => !drop.has(p));
  if (keep.length === 0) throw new ToolInputError('That would remove every page. Keep at least one.');
  return pick(src, keep);
}

export async function organize(bytes: Uint8Array, opts: { order?: string }): Promise<Uint8Array> {
  const src = await load(bytes);
  return pick(src, parsePages(opts.order ?? '', src.getPageCount()));
}

export async function rotate(bytes: Uint8Array, opts: { degrees?: string | number; pages?: string }): Promise<Uint8Array> {
  const doc = await load(bytes);
  const angle = Number(opts.degrees ?? 90);
  if (![90, 180, 270].includes(angle)) throw new ToolInputError('Rotate by 90, 180 or 270 degrees.');
  const pages = opts.pages?.trim() ? parsePages(opts.pages, doc.getPageCount()) : doc.getPageIndices().map((i) => i + 1);
  for (const p of new Set(pages)) {
    const page = doc.getPage(p - 1);
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }
  return save(doc);
}

export async function pageNumbers(bytes: Uint8Array, opts: { position?: string; startAt?: string | number; fontSize?: string | number }): Promise<Uint8Array> {
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const size = Math.min(48, Math.max(6, Number(opts.fontSize ?? 12)));
  const start = Math.max(0, Math.round(Number(opts.startAt ?? 1)));
  const [vertical, horizontal] = (opts.position ?? 'bottom-center').split('-') as ['top' | 'bottom', 'left' | 'center' | 'right'];
  doc.getPages().forEach((page, i) => {
    const label = String(start + i);
    const { width, height } = page.getSize();
    const w = font.widthOfTextAtSize(label, size);
    const margin = 28;
    const x = horizontal === 'left' ? margin : horizontal === 'right' ? width - margin - w : (width - w) / 2;
    const y = vertical === 'top' ? height - margin - size : margin;
    page.drawText(label, { x, y, size, font, color: rgb(0.1, 0.1, 0.1) });
  });
  return save(doc);
}

export async function watermark(bytes: Uint8Array, opts: { text?: string; fontSize?: string | number; opacity?: string | number; rotation?: string | number }): Promise<Uint8Array> {
  const text = (opts.text ?? '').trim();
  if (!text) throw new ToolInputError('Enter the watermark text.');
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const size = Math.min(200, Math.max(8, Number(opts.fontSize ?? 48)));
  const opacity = Math.min(1, Math.max(0.05, Number(opts.opacity ?? 0.2)));
  const angle = Number(opts.rotation ?? 45);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const w = font.widthOfTextAtSize(text, size);
    const rad = (angle * Math.PI) / 180;
    // Centre the rotated text on the page.
    const x = width / 2 - (w / 2) * Math.cos(rad) + (size / 2) * Math.sin(rad);
    const y = height / 2 - (w / 2) * Math.sin(rad) - (size / 2) * Math.cos(rad);
    page.drawText(text, { x, y, size, font, color: rgb(0.85, 0.18, 0.13), opacity, rotate: degrees(angle) });
  }
  return save(doc);
}

export interface PageImage {
  bytes: Uint8Array;
  kind: 'jpg' | 'png';
}

const SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const;

/** Images → one PDF, a page per image (JPG/PNG; other formats are converted to JPG before). */
export async function imagesToPdf(images: PageImage[], opts: { orientation?: string; pageSize?: string; margin?: string | number }): Promise<Uint8Array> {
  if (images.length === 0) throw new ToolInputError('Add at least one image.');
  const doc = await PDFDocument.create();
  const margin = Math.max(0, Number(opts.margin ?? 0));
  for (const img of images) {
    const embedded = img.kind === 'png' ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
    if (opts.pageSize === 'fit' || !opts.pageSize) {
      const page = doc.addPage([embedded.width + 2 * margin, embedded.height + 2 * margin]);
      page.drawImage(embedded, { x: margin, y: margin, width: embedded.width, height: embedded.height });
      continue;
    }
    const [w0, h0] = SIZES[opts.pageSize as keyof typeof SIZES] ?? SIZES.a4;
    const [w, h] = opts.orientation === 'landscape' ? [h0, w0] : [w0, h0];
    const page = doc.addPage([w, h]);
    const scale = Math.min((w - 2 * margin) / embedded.width, (h - 2 * margin) / embedded.height);
    const dw = embedded.width * scale;
    const dh = embedded.height * scale;
    page.drawImage(embedded, { x: (w - dw) / 2, y: (h - dh) / 2, width: dw, height: dh });
  }
  return save(doc);
}

/** Lossless clean-up: rewrites the file with object streams and drops unused objects. */
export async function compressLossless(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await load(bytes);
  return save(doc);
}

export async function pageCount(bytes: Uint8Array): Promise<number> {
  return (await load(bytes)).getPageCount();
}

/** Page sizes (points), so a rasterised copy keeps the same page geometry. */
export async function pageSizes(bytes: Uint8Array): Promise<{ width: number; height: number }[]> {
  return (await load(bytes)).getPages().map((p) => p.getSize());
}

/** Rebuild a PDF from JPEG page images at the given page sizes (lossy compression of scans). */
export async function imagesOnPages(images: Uint8Array[], sizes: { width: number; height: number }[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const [i, bytes] of images.entries()) {
    const img = await doc.embedJpg(bytes);
    const size = sizes[i] ?? { width: img.width, height: img.height };
    const page = doc.addPage([size.width, size.height]);
    page.drawImage(img, { x: 0, y: 0, width: size.width, height: size.height });
  }
  return save(doc);
}
