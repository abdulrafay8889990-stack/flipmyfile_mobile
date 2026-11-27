import { PDFDocument } from 'pdf-lib';
import {
  extractPages,
  imagesToPdf,
  merge,
  organize,
  pageCount,
  pageNumbers,
  parsePages,
  removePages,
  rotate,
  split,
  ToolInputError,
  watermark,
  compressLossless,
} from '../engines/pdf';

/** A PDF whose page N is N×100 points wide, so pages can be told apart after copying. */
async function samplePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= pages; i++) doc.addPage([i * 100, 500]);
  return doc.save();
}
const widths = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((p) => Math.round(p.getWidth()));

// 1×1 PNG and JPEG.
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const JPG = Uint8Array.from(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
    'base64',
  ),
);

describe('page ranges', () => {
  it('parses ranges, reverse ranges and single pages', () => {
    expect(parsePages('1-3, 5', 6)).toEqual([1, 2, 3, 5]);
    expect(parsePages('4-2', 6)).toEqual([4, 3, 2]);
  });
  it('explains bad input', () => {
    expect(() => parsePages('9', 3)).toThrow(/this PDF has 3 pages/);
    expect(() => parsePages('a-b', 3)).toThrow(ToolInputError);
    expect(() => parsePages(' ', 3)).toThrow(/Enter the pages/);
  });
});

describe('PDF tools', () => {
  it('merges in order', async () => {
    const out = await merge([await samplePdf(2), await samplePdf(1)]);
    expect(await widths(out)).toEqual([100, 200, 100]);
    await expect(merge([await samplePdf(1)])).rejects.toThrow(/at least two/);
  });

  it('splits every page, by ranges, or a selection', async () => {
    const src = await samplePdf(4);
    expect((await split(src, { mode: 'all' }, 'doc')).map((f) => f.name)).toEqual(['doc-page-1.pdf', 'doc-page-2.pdf', 'doc-page-3.pdf', 'doc-page-4.pdf']);
    const parts = await split(src, { mode: 'ranges', ranges: '1-2,4' });
    expect(await Promise.all(parts.map((p) => widths(p.bytes)))).toEqual([[100, 200], [400]]);
    expect(await widths((await split(src, { mode: 'selected', pages: '3,1' }))[0]!.bytes)).toEqual([300, 100]);
  });

  it('extracts, removes and reorders pages', async () => {
    const src = await samplePdf(5);
    expect(await widths((await extractPages(src, { pages: '2-3' }))[0]!.bytes)).toEqual([200, 300]);
    expect(await extractPages(src, { pages: '2,5', selectionMode: 'individual' })).toHaveLength(2);
    expect(await widths(await removePages(src, { pages: '1,3-4' }))).toEqual([200, 500]);
    await expect(removePages(src, { pages: '1-5' })).rejects.toThrow(/every page/);
    expect(await widths(await organize(src, { order: '5,4,3,2,1' }))).toEqual([500, 400, 300, 200, 100]);
  });

  it('rotates all or chosen pages', async () => {
    const out = await PDFDocument.load(await rotate(await samplePdf(3), { degrees: '90', pages: '2' }));
    expect(out.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 0]);
    const all = await PDFDocument.load(await rotate(await samplePdf(2), { degrees: 180 }));
    expect(all.getPages().map((p) => p.getRotation().angle)).toEqual([180, 180]);
    await expect(rotate(await samplePdf(1), { degrees: 45 })).rejects.toThrow(/90, 180 or 270/);
  });

  it('adds page numbers and a watermark without changing the page count', async () => {
    const src = await samplePdf(3);
    expect(await pageCount(await pageNumbers(src, { position: 'top-right', startAt: 5 }))).toBe(3);
    expect(await pageCount(await watermark(src, { text: 'CONFIDENTIAL' }))).toBe(3);
    await expect(watermark(src, { text: ' ' })).rejects.toThrow(/watermark text/);
  });

  it('turns JPG and PNG images into pages', async () => {
    const a4 = await PDFDocument.load(await imagesToPdf([{ bytes: JPG, kind: 'jpg' }, { bytes: PNG, kind: 'png' }], { pageSize: 'a4', orientation: 'landscape', margin: 20 }));
    expect(a4.getPageCount()).toBe(2);
    expect(Math.round(a4.getPage(0).getWidth())).toBe(842);
    const fit = await PDFDocument.load(await imagesToPdf([{ bytes: PNG, kind: 'png' }], { pageSize: 'fit' }));
    expect(Math.round(fit.getPage(0).getWidth())).toBe(1);
  });

  it('rewrites a PDF losslessly and refuses non-PDFs', async () => {
    expect(await pageCount(await compressLossless(await samplePdf(2)))).toBe(2);
    await expect(merge([new Uint8Array([1, 2, 3]), await samplePdf(1)])).rejects.toThrow(/not a readable PDF/);
  });
});
