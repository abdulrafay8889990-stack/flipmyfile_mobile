import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import TextRecognition, { TextRecognitionScript } from '@react-native-ml-kit/text-recognition';
import PdfThumbnail from 'react-native-pdf-thumbnail';
import * as Crypto from 'expo-crypto';
import mammoth from 'mammoth';
import { zipSync } from 'fflate';
import { adoptResult, baseName, newRunFolder, readBytes, writeResult, type Picked, type SavedFile } from '../files';
import * as pdf from './pdf';
import { ToolInputError } from './pdf';
import * as extra from './pdfExtra';
import { docxToHtml, escapeHtml, htmlToPdfFile, NeedsServer, pagesToMarkdown, sheetToHtml, webToHtml } from './documents';

export { NeedsServer };

export interface RunResult {
  files: SavedFile[];
  text?: string;
  note?: string;
  /** Settings read back from the result (e.g. a scan's page size), shown as rows. */
  details?: pdf.ResultDetail[];
}

type Options = Record<string, string>;
const num = (v: string | undefined, fallback: number) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
const optNum = (v: string | undefined) => (v === undefined || v.trim() === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

const ext = (p: Picked) => p.name.split('.').pop()?.toLowerCase() ?? '';
const isPdf = (p: Picked) => ext(p) === 'pdf' || /pdf/i.test(p.mimeType ?? '');
const isJpeg = (p: Picked) => /jpe?g|jfif/i.test(p.mimeType ?? p.name);
const isPng = (p: Picked) => /png/i.test(p.mimeType ?? p.name);
const isSvg = (p: Picked) => ext(p) === 'svg' || /svg/i.test(p.mimeType ?? '');

/** JPG and PNG go into a PDF as they are; anything else (HEIC, WebP…) is converted to JPG first. */
async function pdfImage(p: Picked): Promise<pdf.PageImage> {
  if (isJpeg(p)) {
    const bytes = await readBytes(p.uri);
    // A sideways-tagged photo is redrawn upright: the PDF must show it as the phone does.
    if (pdf.exifOrientation(bytes) === 1) return { bytes, kind: 'jpg' };
    const ref = await ImageManipulator.manipulate(p.uri).renderAsync();
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
    return { bytes: await readBytes(out.uri), kind: 'jpg' };
  }
  if (isPng(p)) return { bytes: await readBytes(p.uri), kind: 'png' };
  if (isSvg(p)) throw new NeedsServer();
  const ref = await ImageManipulator.manipulate(p.uri).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return { bytes: await readBytes(out.uri), kind: 'jpg' };
}

async function saveAll(outs: pdf.OutFile[]): Promise<SavedFile[]> {
  const folder = newRunFolder();
  return Promise.all(outs.map((o) => writeResult(folder, o.name, o.bytes)));
}

/** Pack several results into one ZIP (for "Share all"). */
export async function zipResults(files: SavedFile[], name: string): Promise<SavedFile> {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.name] = await readBytes(f.uri);
  return writeResult(newRunFolder(), name, zipSync(entries, { level: 0 }));
}

const percentSmaller = (before: number, after: number) => Math.max(0, Math.round((1 - after / before) * 100));

/** Render every page of a PDF to JPEG files. */
async function pageImages(uri: string, options: { quality: number; maxWidth?: number }) {
  return PdfThumbnail.generateAllPages(uri, options).catch((err: { code?: string }) => {
    if (err.code === 'PASSWORD_PROTECTED') throw new ToolInputError('This PDF is password-protected. Unlock it first.');
    throw new ToolInputError('This file is not a readable PDF.');
  });
}

/** On-device text recognition. Latin and Devanagari scripts; Urdu and Arabic go to the server. */
function scriptFor(language: string | undefined) {
  const lang = language || 'eng';
  if (lang === 'hin') return TextRecognitionScript.DEVANAGARI;
  if (['eng', 'spa', 'fra', 'deu'].includes(lang)) return TextRecognitionScript.LATIN;
  throw new NeedsServer('Reading this language runs on the FlipMyFile server.');
}

async function recognise(imageUri: string, script: TextRecognitionScript, upscale = false): Promise<string> {
  let uri = imageUri;
  if (upscale) {
    // PDF pages render at 1 px per point; doubling them helps recognition of small print.
    const src = await ImageManipulator.manipulate(imageUri).renderAsync();
    const out = await (await ImageManipulator.manipulate(imageUri).resize({ width: src.width * 2, height: null }).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
    uri = out.uri;
  }
  return (await TextRecognition.recognize(uri, script)).text.trim();
}

async function pdfText(p: Picked, script: TextRecognitionScript): Promise<string[]> {
  const pages = await pageImages(p.uri, { quality: 92 });
  const texts: string[] = [];
  for (const page of pages) texts.push(await recognise(page.uri, script, true));
  return texts;
}

async function convertImages(inputs: Picked[], format: SaveFormat, quality: number, size?: { width: number; height: number }): Promise<{ files: SavedFile[]; note?: string }> {
  const extOut = format === SaveFormat.PNG ? 'png' : format === SaveFormat.JPEG ? 'jpg' : 'webp';
  const folder = newRunFolder();
  const files: SavedFile[] = [];
  for (const p of inputs) {
    if (isSvg(p)) throw new NeedsServer();
    let ctx = ImageManipulator.manipulate(p.uri);
    // One side given: the other follows the aspect ratio.
    if (size && (size.width > 0 || size.height > 0)) ctx = ctx.resize({ width: size.width > 0 ? size.width : null, height: size.width > 0 ? null : size.height });
    const out = await (await ctx.renderAsync()).saveAsync({ format, compress: Math.min(1, Math.max(0.05, quality / 100)) });
    files.push(await adoptResult(folder, out.uri, `${baseName(p.name)}.${extOut}`));
  }
  const before = inputs.reduce((n, p) => n + (p.size ?? 0), 0);
  const after = files.reduce((n, f) => n + f.size, 0);
  return { files, note: before > 0 && after < before ? `${percentSmaller(before, after)}% smaller` : undefined };
}

const textFile = async (name: string, text: string): Promise<RunResult> => ({ files: await saveAll([{ name, bytes: new TextEncoder().encode(text) }]), text });

async function printed(html: string, name: string): Promise<RunResult> {
  const uri = await htmlToPdfFile(html);
  return { files: [await adoptResult(newRunFolder(), uri, name)] };
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Run a tool on the phone. Throws ToolInputError with a message for the user, or NeedsServer when
 * this file type or option can only be handled by the FlipMyFile server (the caller then sends it).
 */
export async function runTool(toolId: string, inputs: Picked[], options: Options): Promise<RunResult> {
  const first = inputs[0];
  const base = first ? baseName(first.name) : 'file';
  const one = async (bytes: Uint8Array, name: string) => ({ files: await saveAll([{ name, bytes }]) });
  const firstBytes = () => readBytes(first!.uri);

  switch (toolId) {
    // ── Organize & edit ───────────────────────────────────────────────────
    case 'merge':
      return one(await pdf.merge(await Promise.all(inputs.map((i) => readBytes(i.uri)))), 'merged.pdf');
    case 'split':
      return { files: await saveAll(await pdf.split(await firstBytes(), options, base)) };
    case 'extract-pages':
      return { files: await saveAll(await pdf.extractPages(await firstBytes(), options, base)) };
    case 'remove-pages':
      return one(await pdf.removePages(await firstBytes(), options), `${base}-edited.pdf`);
    case 'organize':
      return one(await pdf.organize(await firstBytes(), options), `${base}-organized.pdf`);
    case 'rotate':
      return one(await pdf.rotate(await firstBytes(), options), `${base}-rotated.pdf`);
    case 'page-numbers':
      return one(await pdf.pageNumbers(await firstBytes(), options), `${base}-numbered.pdf`);
    case 'watermark':
      return one(await pdf.watermark(await firstBytes(), options), `${base}-watermarked.pdf`);
    case 'crop-pdf':
      return one(
        await extra.cropPdf(await firstBytes(), { top: num(options.top, 24), right: num(options.right, 24), bottom: num(options.bottom, 24), left: num(options.left, 24) }, options.pages),
        `${base}-cropped.pdf`,
      );
    case 'pdf-metadata': {
      if (options.mode === 'strip') return { ...(await one(await extra.stripMetadata(await firstBytes()), `${base}.pdf`)), note: 'Metadata removed' };
      const { bytes, changed } = await extra.editMetadata(await firstBytes(), options);
      return { ...(await one(bytes, `${base}.pdf`)), note: `Updated ${changed.join(', ')}` };
    }
    case 'pdf-forms': {
      const r = await extra.processForm(await firstBytes(), options.mode || 'list', options.values, options.flatten === 'yes');
      if (r.isReport) return textFile(`${base}-fields.txt`, new TextDecoder().decode(r.bytes));
      return { ...(await one(r.bytes, `${base}-${options.mode === 'flatten' ? 'flattened' : 'filled'}.pdf`)), note: r.note };
    }
    case 'sign-pdf': {
      const doc = inputs.find(isPdf);
      if (!doc) throw new ToolInputError('Add the PDF to sign.');
      const img = inputs.find((p) => !isPdf(p));
      const bytes = await readBytes(doc.uri);
      const signed = await extra.signPdf(
        bytes,
        { mode: options.mode === 'image' ? 'image' : 'type', name: options.name, page: optNum(options.page), x: num(options.x, 58), y: num(options.y, 12), width: num(options.width, 28), audit: options.audit !== 'no' },
        await sha256Hex(bytes),
        img ? { bytes: (await pdfImage(img)).bytes, png: isPng(img) } : undefined,
      );
      return one(signed, `${baseName(doc.name)}-signed.pdf`);
    }
    case 'repair-pdf': {
      const { bytes, notes } = await extra.repairPdf(await firstBytes());
      return { ...(await one(bytes, `${base}-repaired.pdf`)), note: notes.join('; ') };
    }

    // ── To PDF ────────────────────────────────────────────────────────────
    case 'images-to-pdf':
    case 'heic-to-pdf':
    case 'scan-to-pdf': {
      const images = [];
      for (const p of inputs) images.push(await pdfImage(p));
      const made = await pdf.imagesToPdf(images, options);
      const result = await one(made, toolId === 'scan-to-pdf' ? 'scan.pdf' : `${base}.pdf`);
      return { ...result, details: await pdf.pageSetup(made, options) };
    }
    case 'word-to-pdf':
    case 'docx-to-pdf': {
      if (ext(first!) !== 'docx') throw new NeedsServer('Old Word, RTF and ODT files are converted on the FlipMyFile server.');
      return printed(await docxToHtml(await firstBytes(), base), `${base}.pdf`);
    }
    case 'excel-to-pdf':
      return printed(sheetToHtml(await firstBytes(), base), `${base}.pdf`);
    case 'html-to-pdf':
      return printed(await webToHtml(options.source || 'url', options.url, options.html), options.source === 'html' ? 'page.pdf' : `${baseName((options.url ?? 'page').replace(/^https?:\/\//, ''))}.pdf`);
    case 'document-converter': {
      const e = ext(first!);
      if (e === 'docx' && options.format === 'pdf') return printed(await docxToHtml(await firstBytes(), base), `${base}.pdf`);
      if (e === 'docx' && options.format === 'txt') {
        const bytes = await firstBytes();
        const { value } = await mammoth.extractRawText({ arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });
        return textFile(`${base}.txt`, value);
      }
      if (e === 'txt' && options.format === 'pdf') {
        const text = new TextDecoder().decode(await firstBytes());
        return printed(`<!doctype html><html><head><meta charset="utf-8"><style>@page{margin:18mm}body{font:11pt/1.5 -apple-system,Roboto,Arial;white-space:pre-wrap}</style></head><body>${escapeHtml(text)}</body></html>`, `${base}.pdf`);
      }
      throw new NeedsServer();
    }

    // ── From PDF ──────────────────────────────────────────────────────────
    case 'compress': {
      const original = await firstBytes();
      let best = await pdf.compressLossless(original);
      // "screen" and "ebook" also try page images, which shrinks scans a lot (text stops being selectable).
      const tier = options.tier ?? 'ebook';
      if (tier !== 'printer') {
        const settings = tier === 'screen' ? { quality: 45, maxWidth: 1240 } : { quality: 70, maxWidth: 1654 };
        const pages = await pageImages(first!.uri, settings);
        const raster = await pdf.imagesOnPages(await Promise.all(pages.map((p) => readBytes(p.uri))), await pdf.pageSizes(original));
        if (raster.length < best.length) best = raster;
      }
      const saved = percentSmaller(original.length, best.length);
      const result = await one(best.length < original.length ? best : original, `${base}-compressed.pdf`);
      return { ...result, note: saved > 0 ? `${saved}% smaller` : 'This PDF is already as small as it gets.' };
    }
    case 'pdf-to-jpg':
    case 'pdf-converter': {
      const format = toolId === 'pdf-converter' ? options.format : options.format === 'png' ? 'png' : 'jpg';
      if (toolId === 'pdf-converter' && format === 'txt') return runTool('extract-text', inputs, { language: 'eng' });
      if (format !== 'jpg' && format !== 'png') throw new NeedsServer();
      const png = format === 'png';
      const pages = await pageImages(first!.uri, { quality: num(options.quality, 80) });
      const folder = newRunFolder();
      const files: SavedFile[] = [];
      for (const [i, page] of pages.entries()) {
        const name = `${base}-page-${i + 1}.${png ? 'png' : 'jpg'}`;
        if (png) {
          const out = await (await ImageManipulator.manipulate(page.uri).renderAsync()).saveAsync({ format: SaveFormat.PNG });
          files.push(await adoptResult(folder, out.uri, name));
        } else files.push(await adoptResult(folder, page.uri, name));
      }
      return { files };
    }
    case 'ocr-pdf': {
      const pages = await pdfText(first!, scriptFor(options.language));
      const text = pages.map((t, i) => `— Page ${i + 1} —\n${t}`).join('\n\n');
      if (!pages.some(Boolean)) throw new ToolInputError('No text was found on these pages.');
      return textFile(`${base}.txt`, text);
    }
    case 'pdf-to-markdown': {
      const pages = await pdfText(first!, TextRecognitionScript.LATIN);
      if (!pages.some(Boolean)) throw new ToolInputError('No text was found on these pages.');
      return textFile(`${base}.md`, pagesToMarkdown(pages, base));
    }
    case 'extract-text': {
      const script = scriptFor(options.language);
      const parts: string[] = [];
      for (const p of inputs) parts.push(...(isPdf(p) ? await pdfText(p, script) : [await recognise(p.uri, script)]));
      const text = parts.filter(Boolean).join('\n\n');
      if (!text) throw new ToolInputError('No text was found. Try a sharper, well-lit image.');
      return textFile(`${base}.txt`, text);
    }

    // ── Images ────────────────────────────────────────────────────────────
    case 'convert-image': {
      if (options.format === 'avif') throw new NeedsServer('AVIF images are made on the FlipMyFile server.');
      const width = num(options.width, 0);
      const height = num(options.height, 0);
      if (width > 0 && height > 0 && options.fit && options.fit !== 'inside') throw new NeedsServer();
      const format = options.format === 'png' ? SaveFormat.PNG : options.format === 'jpeg' ? SaveFormat.JPEG : SaveFormat.WEBP;
      return convertImages(inputs, format, num(options.quality, 82), { width, height });
    }
    case 'webp-to-png':
    case 'jfif-to-png':
    case 'heic-to-png':
      return convertImages(inputs, SaveFormat.PNG, 100);
    case 'webp-to-jpg':
    case 'heic-to-jpg':
      return convertImages(inputs, SaveFormat.JPEG, num(options.quality, 90));
    case 'compress-image': {
      // The desktop's levels; a result that isn't smaller in the same format keeps the original.
      const quality = options.level === 'strong' ? 55 : options.level === 'light' ? 85 : 72;
      const folder = newRunFolder();
      const files: SavedFile[] = [];
      let before = 0;
      let after = 0;
      for (const p of inputs) {
        const keep = isPng(p) ? SaveFormat.PNG : /webp/i.test(p.mimeType ?? p.name) ? SaveFormat.WEBP : SaveFormat.JPEG;
        const format = options.format === 'jpeg' ? SaveFormat.JPEG : options.format === 'webp' ? SaveFormat.WEBP : keep;
        const ext = format === SaveFormat.PNG ? 'png' : format === SaveFormat.WEBP ? 'webp' : 'jpg';
        const out = await (await ImageManipulator.manipulate(p.uri).renderAsync()).saveAsync({ format, compress: quality / 100 });
        const name = `${baseName(p.name)}-compressed.${ext}`;
        let saved = await adoptResult(folder, out.uri, name);
        const original = p.size ?? (await readBytes(p.uri)).length;
        if (saved.size >= original && format === keep) saved = await adoptResult(folder, p.uri, name);
        before += original;
        after += saved.size;
        files.push(saved);
      }
      return {
        files,
        note: after < before ? `Saved ${percentSmaller(before, after)}%` : 'These images are already well optimised, so they couldn’t be made any smaller.',
      };
    }

    case 'resize-image': {
      const pixels = options.mode === 'pixels';
      const width = num(options.width, 1280);
      const height = num(options.height, 0);
      // Fill & crop and stretch to exact sizes are done by the server.
      if (pixels && width > 0 && height > 0 && options.fit && options.fit !== 'inside') throw new NeedsServer();
      if (pixels && !width && !height) throw new ToolInputError('Enter a width or a height.');
      const folder = newRunFolder();
      const files: SavedFile[] = [];
      for (const p of inputs) {
        if (isSvg(p)) throw new NeedsServer();
        const keep = isPng(p) ? SaveFormat.PNG : /webp/i.test(p.mimeType ?? p.name) ? SaveFormat.WEBP : SaveFormat.JPEG;
        const format = options.format === 'png' ? SaveFormat.PNG : options.format === 'jpeg' ? SaveFormat.JPEG : options.format === 'webp' ? SaveFormat.WEBP : keep;
        const ext = format === SaveFormat.PNG ? 'png' : format === SaveFormat.WEBP ? 'webp' : 'jpg';
        let ctx = ImageManipulator.manipulate(p.uri);
        if (pixels) {
          // Fit inside the box, keeping the aspect ratio.
          const src = await ImageManipulator.manipulate(p.uri).renderAsync();
          const scale = Math.min(width > 0 ? width / src.width : Infinity, height > 0 ? height / src.height : Infinity);
          ctx = ctx.resize({ width: Math.max(1, Math.round(src.width * scale)), height: Math.max(1, Math.round(src.height * scale)) });
        } else {
          const src = await ImageManipulator.manipulate(p.uri).renderAsync();
          const f = num(options.percent, 50) / 100;
          ctx = ctx.resize({ width: Math.max(1, Math.round(src.width * f)), height: Math.max(1, Math.round(src.height * f)) });
        }
        const out = await (await ctx.renderAsync()).saveAsync({ format, compress: 0.9 });
        files.push(await adoptResult(folder, out.uri, `${baseName(p.name)}-resized.${ext}`));
      }
      return { files };
    }

    case 'ocr-image': {
      const script = scriptFor(options.language);
      const texts: string[] = [];
      for (const p of inputs) texts.push(await recognise(p.uri, script));
      const text = texts.filter(Boolean).join('\n\n');
      if (!text) throw new ToolInputError('No text was found in this image. Try a sharper, well-lit photo.');
      return textFile(`${base}.txt`, text);
    }

    default:
      // Office layouts, PowerPoint, e-books, PDF/A, encryption, AI…: the server does these.
      throw new NeedsServer();
  }
}
