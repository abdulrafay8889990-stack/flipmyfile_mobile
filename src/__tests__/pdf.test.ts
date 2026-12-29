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
  exifOrientation,
  pageSetup,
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

describe('Scan to PDF page setup (QA: show the applied settings)', () => {
  const opts = (pageSize: string, orientation = 'portrait', margin = '0') => ({ pageSize, orientation, margin });

  it('reads A4 landscape with a small margin back from the file', async () => {
    const made = await imagesToPdf([{ bytes: PNG, kind: 'png' }], opts('a4', 'landscape', '20'));
    expect(await pageSetup(made, opts('a4', 'landscape', '20'))).toEqual([
      { label: 'Page size', value: 'A4 (297 × 210 mm)' },
      { label: 'Orientation', value: 'Landscape' },
      { label: 'Margin', value: 'Small (7 mm)' },
      { label: 'Photo', value: 'Whole photo' },
      { label: 'Pages', value: '1' },
    ]);
  });

  it('reads US Letter portrait with a big margin', async () => {
    const made = await imagesToPdf([{ bytes: JPG, kind: 'jpg' }, { bytes: PNG, kind: 'png' }], opts('letter', 'portrait', '40'));
    const rows = await pageSetup(made, opts('letter', 'portrait', '40'));
    expect(rows.map((r) => r.value)).toEqual(['US Letter (216 × 279 mm)', 'Portrait', 'Big (14 mm)', 'Whole photo', '2']);
  });

  /** The JPEG fixture with its frame header claiming a phone photo's size (pdf-lib reads only the header). */
  const sized = (width: number, height: number) => {
    const out = Uint8Array.from(JPG);
    for (let i = 2; i + 8 < out.length; i++) {
      if (out[i] === 0xff && (out[i + 1] === 0xc0 || out[i + 1] === 0xc2)) {
        out[i + 5] = height >> 8; out[i + 6] = height & 255; out[i + 7] = width >> 8; out[i + 8] = width & 255;
        return out;
      }
    }
    throw new Error('no frame header');
  };

  it('keeps "Same as photo" pages to a printable size, in the photo’s shape', async () => {
    const made = await imagesToPdf([{ bytes: sized(3000, 4000), kind: 'jpg' }], opts('fit'));
    const page = (await PDFDocument.load(made)).getPage(0);
    expect(Math.round(page.getHeight())).toBe(842);
    expect(Math.round(page.getWidth())).toBe(631);
    expect(await pageSetup(made, opts('fit'))).toEqual([
      { label: 'Page size', value: 'Same as photo (223 × 297 mm)' },
      { label: 'Orientation', value: 'Portrait (follows the photo)' },
      { label: 'Margin', value: 'No margin' },
      { label: 'Pages', value: '1' },
    ]);
  });

  it('lists mixed orientations when each page follows its photo', async () => {
    const made = await imagesToPdf([{ bytes: sized(3000, 4000), kind: 'jpg' }, { bytes: sized(4000, 3000), kind: 'jpg' }], opts('fit', 'portrait', '20'));
    const rows = await pageSetup(made, opts('fit', 'portrait', '20'));
    expect(rows.map((r) => r.value)).toEqual(['Same as photo (each page matches its photo)', '1 portrait, 1 landscape (follows each photo)', 'Small (7 mm)', '2']);
  });
});

describe('Scan to PDF orientation and fill (Bg-23)', () => {
  const sized = (width: number, height: number) => {
    const out = Uint8Array.from(JPG);
    for (let i = 2; i + 8 < out.length; i++) {
      if (out[i] === 0xff && (out[i + 1] === 0xc0 || out[i + 1] === 0xc2)) {
        out[i + 5] = height >> 8; out[i + 6] = height & 255; out[i + 7] = width >> 8; out[i + 8] = width & 255;
        return out;
      }
    }
    throw new Error('no frame header');
  };

  it('Auto turns each A4 page to match its photo', async () => {
    const options = { pageSize: 'a4', orientation: 'auto', margin: '0' };
    const made = await imagesToPdf([{ bytes: sized(4000, 3000), kind: 'jpg' }, { bytes: sized(3000, 4000), kind: 'jpg' }], options);
    const doc = await PDFDocument.load(made);
    expect(doc.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())])).toEqual([[842, 595], [595, 842]]);
    expect((await pageSetup(made, options))[1]!.value).toBe('1 portrait, 1 landscape (follows each photo)');
  });

  it('Fill the page clips to the margin box and says so', async () => {
    const options = { pageSize: 'a4', orientation: 'portrait', margin: '0', scale: 'fill' };
    const made = await imagesToPdf([{ bytes: sized(4000, 3000), kind: 'jpg' }], options);
    expect((await pageSetup(made, options)).find((r) => r.label === 'Photo')!.value).toBe('Fills the page (edges trimmed)');
  });
});

describe('exifOrientation', () => {
  /** A JPEG header with only an EXIF orientation tag. */
  const tagged = (value: number, little = false) => {
    const u16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]);
    const u32 = (n: number) => (little ? [...u16(n & 0xffff), ...u16(n >>> 16)] : [...u16(n >>> 16), ...u16(n & 0xffff)]);
    const tiff = [...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8), ...u16(1), ...u16(0x0112), ...u16(3), ...u32(1), ...u16(value), 0, 0, ...u32(0)];
    const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
    return Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1, 0xff, 0xd9]);
  };

  it('finds the tag in big- and little-endian EXIF', () => {
    expect(exifOrientation(tagged(6))).toBe(6);
    expect(exifOrientation(tagged(8, true))).toBe(8);
  });

  it('treats untagged JPEGs and other files as upright', () => {
    expect(exifOrientation(JPG)).toBe(1);
    expect(exifOrientation(PNG)).toBe(1);
  });
});
