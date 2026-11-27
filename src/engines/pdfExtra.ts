/**
 * More PDF tools on the phone, ported from the website's engines (flipmyfile/backend/src/engines:
 * crop.ts, metadata.ts, forms.ts, sign.ts, repair.ts) so the results match the website.
 * Everything here is pdf-lib: no network, no native code.
 */
import {
  degrees,
  ParseSpeeds,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  type PDFPage,
  PDFRadioGroup,
  PDFTextField,
  rgb,
  StandardFonts,
  type PDFField,
} from 'pdf-lib';
import { parsePages, ToolInputError } from './pdf';

// ── Page geometry (pageBox.ts) ────────────────────────────────────────────

type Rotation = 0 | 90 | 180 | 270;
function pageFrame(page: PDFPage) {
  const box = page.getCropBox();
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  const rotation = ((Math.round(angle / 90) * 90) % 360) as Rotation;
  const { x: bx, y: by, width: bw, height: bh } = box;
  const sideways = rotation === 90 || rotation === 270;
  const toUser = (vx: number, vy: number) => {
    switch (rotation) {
      case 90:
        return { x: bx + bw - vy, y: by + vx };
      case 180:
        return { x: bx + bw - vx, y: by + bh - vy };
      case 270:
        return { x: bx + vy, y: by + bh - vx };
      default:
        return { x: bx + vx, y: by + vy };
    }
  };
  return { width: sideways ? bh : bw, height: sideways ? bw : bh, rotation, toUser };
}

const load = async (bytes: Uint8Array, opts?: Parameters<typeof PDFDocument.load>[1]) => {
  try {
    return await PDFDocument.load(bytes, opts);
  } catch (err) {
    if (err instanceof Error && /encrypt/i.test(err.message)) throw new ToolInputError('This PDF is password-protected. Unlock it first.');
    throw new ToolInputError('This file is not a readable PDF. Try “Repair PDF” first.');
  }
};

// ── Crop ──────────────────────────────────────────────────────────────────

export interface CropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

function userSideMargins(v: CropMargins, rotation: Rotation): CropMargins {
  switch (rotation) {
    case 90:
      return { left: v.top, right: v.bottom, bottom: v.left, top: v.right };
    case 180:
      return { left: v.right, right: v.left, bottom: v.top, top: v.bottom };
    case 270:
      return { left: v.bottom, right: v.top, top: v.left, bottom: v.right };
    default:
      return v;
  }
}

/** Narrow each page's CropBox by the margins (points, as the page is displayed). */
export async function cropPdf(input: Uint8Array, margins: CropMargins, spec?: string): Promise<Uint8Array> {
  const doc = await load(input);
  const total = doc.getPageCount();
  // parsePages is 1-based here (unlike the server's); pages are 0-based in pdf-lib.
  const targets = spec?.trim() ? [...new Set(parsePages(spec, total).map((p) => p - 1))] : Array.from({ length: total }, (_, i) => i);
  for (const index of targets) {
    const page = doc.getPage(index);
    const box = page.getCropBox();
    const m = userSideMargins(margins, pageFrame(page).rotation);
    const w = box.width - m.left - m.right;
    const h = box.height - m.top - m.bottom;
    if (w <= 0 || h <= 0) throw new ToolInputError(`The margins are larger than page ${index + 1} (${Math.round(box.width)}×${Math.round(box.height)} pt).`);
    page.setCropBox(box.x + m.left, box.y + m.bottom, w, h);
  }
  return doc.save();
}

// ── Metadata ──────────────────────────────────────────────────────────────

export async function editMetadata(input: Uint8Array, edit: { title?: string; author?: string; subject?: string; keywords?: string }) {
  const doc = await load(input, { updateMetadata: false });
  const changed: string[] = [];
  if (edit.title) {
    doc.setTitle(edit.title);
    changed.push('title');
  }
  if (edit.author) {
    doc.setAuthor(edit.author);
    changed.push('author');
  }
  if (edit.subject) {
    doc.setSubject(edit.subject);
    changed.push('subject');
  }
  if (edit.keywords) {
    doc.setKeywords(edit.keywords.split(',').map((k) => k.trim()).filter(Boolean));
    changed.push('keywords');
  }
  if (changed.length === 0) throw new ToolInputError('Fill in at least one field to change.');
  doc.setModificationDate(new Date());
  return { bytes: await doc.save(), changed };
}

/** Remove the Info dictionary and the XMP stream. */
export async function stripMetadata(input: Uint8Array): Promise<Uint8Array> {
  const doc = await load(input, { updateMetadata: false });
  doc.context.trailerInfo.Info = undefined;
  doc.catalog.delete(PDFName.of('Metadata'));
  return doc.save({ updateFieldAppearances: false });
}

// ── Forms ─────────────────────────────────────────────────────────────────

interface FieldInfo {
  name: string;
  type: string;
  options?: string[];
  value?: string;
}

function describe(field: PDFField): FieldInfo {
  const name = field.getName();
  if (field instanceof PDFTextField) return { name, type: 'text', value: field.getText() ?? '' };
  if (field instanceof PDFCheckBox) return { name, type: 'checkbox', options: ['yes', 'no'], value: field.isChecked() ? 'yes' : 'no' };
  if (field instanceof PDFRadioGroup) return { name, type: 'radio', options: field.getOptions(), value: field.getSelected() ?? '' };
  if (field instanceof PDFDropdown) return { name, type: 'dropdown', options: field.getOptions(), value: field.getSelected().join(', ') };
  if (field instanceof PDFOptionList) return { name, type: 'list', options: field.getOptions(), value: field.getSelected().join(', ') };
  return { name, type: 'other' };
}

export function parseFieldValues(spec: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const raw of spec.split(/[\n;]/)) {
    const line = raw.trim();
    if (!line) continue;
    const at = line.indexOf('=');
    if (at < 1) throw new ToolInputError(`"${line}" is not a name=value pair.`);
    values.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
  }
  if (values.size === 0) throw new ToolInputError('Enter at least one field, like fullName=Ada Lovelace.');
  return values;
}

function applyValue(field: PDFField, value: string) {
  const name = field.getName();
  if (field instanceof PDFTextField) return field.setText(value);
  if (field instanceof PDFCheckBox) return ['yes', 'true', 'on', '1', 'x', 'checked'].includes(value.toLowerCase()) ? field.check() : field.uncheck();
  if (field instanceof PDFRadioGroup || field instanceof PDFDropdown) {
    const options = field.getOptions();
    const match = options.find((o) => o.toLowerCase() === value.toLowerCase());
    if (!match) throw new ToolInputError(`"${value}" is not valid for "${name}". Options: ${options.join(', ')}`);
    return field.select(match);
  }
  if (field instanceof PDFOptionList) {
    const options = field.getOptions();
    const chosen = value.split(',').map((part) => {
      const match = options.find((o) => o.toLowerCase() === part.trim().toLowerCase());
      if (!match) throw new ToolInputError(`"${part.trim()}" is not valid for "${name}". Options: ${options.join(', ')}`);
      return match;
    });
    return field.select(chosen);
  }
  throw new ToolInputError(`"${name}" is a kind of field this tool can't set.`);
}

/** List (text report), fill or flatten an interactive form. */
export async function processForm(input: Uint8Array, mode: string, spec?: string, flattenAfter = false): Promise<{ bytes: Uint8Array; isReport: boolean; note?: string }> {
  const doc = await load(input);
  const form = doc.getForm();
  const fields = form.getFields();
  if (fields.length === 0) throw new ToolInputError('This PDF has no interactive form fields.');
  const described = fields.map(describe);
  if (mode === 'list') {
    const report = [
      `${described.length} form field${described.length === 1 ? '' : 's'}`,
      '',
      ...described.map((f) => [`${f.name}  [${f.type}]`, f.options?.length ? `    options: ${f.options.join(' | ')}` : '', f.value ? `    current: ${f.value}` : ''].filter(Boolean).join('\n')),
      '',
      'Fill these with one name=value per line, for example:',
      `${described[0]!.name}=your value`,
    ].join('\n');
    return { bytes: new TextEncoder().encode(report), isReport: true };
  }
  let filled = 0;
  if (mode === 'fill') {
    const byName = new Map(fields.map((f) => [f.getName(), f]));
    for (const [name, value] of parseFieldValues(spec ?? '')) {
      const field = byName.get(name);
      if (!field) throw new ToolInputError(`This form has no field called "${name}". Run "list the fields" first to see the real names.`);
      applyValue(field, value);
      filled++;
    }
  }
  if (mode === 'flatten' || (mode === 'fill' && flattenAfter)) form.flatten();
  return { bytes: await doc.save(), isReport: false, note: mode === 'fill' ? `${filled} field${filled === 1 ? '' : 's'} filled` : 'Form flattened' };
}

// ── Sign (visible e-signature with an audit line) ─────────────────────────

const INK = rgb(0.05, 0.09, 0.16);
const MUTED = rgb(0.42, 0.45, 0.5);
const isWinAnsi = (s: string) => [...s].every((ch) => ch.charCodeAt(0) < 256);

export interface SignOptions {
  mode: 'type' | 'image';
  name?: string;
  page?: number;
  x: number;
  y: number;
  width: number;
  audit: boolean;
}

export async function signPdf(input: Uint8Array, o: SignOptions, documentHash: string, image?: { bytes: Uint8Array; png: boolean }): Promise<Uint8Array> {
  const doc = await load(input);
  const count = doc.getPageCount();
  const pageNumber = o.page ?? count;
  if (pageNumber < 1 || pageNumber > count) throw new ToolInputError(`This document has ${count} page${count === 1 ? '' : 's'}.`);
  const page = doc.getPage(pageNumber - 1);
  const frame = pageFrame(page);
  const rotate = degrees(frame.rotation);
  const at = (vx: number, vy: number) => frame.toUser(vx, vy);
  const boxWidth = (o.width / 100) * frame.width;
  const left = (o.x / 100) * frame.width;
  const bottom = (o.y / 100) * frame.height;

  if (o.mode === 'image') {
    if (!image) throw new ToolInputError('Add a PNG or JPG of your signature next to the PDF, or switch to a typed signature.');
    const embedded = image.png ? await doc.embedPng(image.bytes) : await doc.embedJpg(image.bytes);
    page.drawImage(embedded, { ...at(left, bottom), width: boxWidth, height: (embedded.height / embedded.width) * boxWidth, rotate });
  } else {
    const name = (o.name ?? '').trim();
    if (!name) throw new ToolInputError('Enter the name to sign with.');
    if (!isWinAnsi(name)) throw new ToolInputError('This name uses letters the phone’s signature font can’t draw. Use a signature image instead.');
    const font = await doc.embedFont(StandardFonts.TimesRomanItalic);
    const size = Math.min(48, (boxWidth / font.widthOfTextAtSize(name, 100)) * 100);
    page.drawText(name, { ...at(left, bottom), size, font, color: INK, rotate });
    page.drawLine({ start: at(left, bottom - 4), end: at(left + boxWidth, bottom - 4), thickness: 0.75, color: MUTED });
  }

  if (o.audit) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const size = 7;
    const stamped = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const lines = [`Signed ${stamped} UTC`, `Original SHA-256 ${documentHash.slice(0, 32)}`];
    const widest = Math.max(...lines.map((l) => font.widthOfTextAtSize(l, size)));
    const auditLeft = Math.max(4, Math.min(left, frame.width - widest - 4));
    lines.forEach((line, i) => page.drawText(line, { ...at(auditLeft, bottom - 16 - i * 9), size, font, color: MUTED, rotate }));
  }
  return doc.save();
}

// ── Repair ────────────────────────────────────────────────────────────────

const HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
function findHeaderOffset(input: Uint8Array): number {
  const limit = Math.min(input.length - HEADER.length, 1024);
  outer: for (let i = 0; i <= limit; i++) {
    for (let j = 0; j < HEADER.length; j++) if (input[i + j] !== HEADER[j]) continue outer;
    return i;
  }
  return -1;
}

export async function repairPdf(input: Uint8Array): Promise<{ bytes: Uint8Array; notes: string[] }> {
  if (input.length === 0) throw new ToolInputError('The file is empty.');
  const notes: string[] = [];
  let bytes = input;
  const headerAt = findHeaderOffset(bytes);
  if (headerAt < 0) throw new ToolInputError('No PDF header found in this file — it may not be a PDF at all.');
  if (headerAt > 0) {
    bytes = bytes.subarray(headerAt);
    notes.push(`removed ${headerAt} junk bytes before the PDF header`);
  }
  const base = { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false } as const;
  let source: PDFDocument;
  try {
    source = await PDFDocument.load(bytes, base);
  } catch {
    try {
      source = await PDFDocument.load(bytes, { ...base, parseSpeed: ParseSpeeds.Slow, capNumbers: true });
      notes.push('reconstructed the document structure');
    } catch {
      throw new ToolInputError('This PDF is too damaged to read, even in recovery mode.');
    }
  }
  let count: number;
  try {
    count = source.getPageCount();
  } catch {
    throw new ToolInputError('The document has no recoverable pages — its page tree is missing.');
  }
  if (count === 0) throw new ToolInputError('The document has no recoverable pages.');
  try {
    const saved = await source.save({ useObjectStreams: false });
    notes.push('rebuilt the cross-reference table');
    return { bytes: saved, notes };
  } catch {
    /* salvage page by page */
  }
  const out = await PDFDocument.create();
  let dropped = 0;
  for (let i = 0; i < count; i++) {
    try {
      const [p] = await out.copyPages(source, [i]);
      out.addPage(p!);
    } catch {
      dropped++;
    }
  }
  if (out.getPageCount() === 0) throw new ToolInputError('This document is too badly damaged to recover any pages.');
  notes.push(dropped ? `salvaged ${out.getPageCount()} of ${count} pages` : `salvaged all ${count} pages`);
  return { bytes: await out.save({ useObjectStreams: false }), notes };
}
