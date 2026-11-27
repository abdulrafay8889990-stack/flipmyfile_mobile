import { PDFDocument, StandardFonts } from 'pdf-lib';
import { cropPdf, editMetadata, processForm, repairPdf, signPdf, stripMetadata } from '../engines/pdfExtra';
import { ToolInputError } from '../engines/pdf';

async function makePdf(pages = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) doc.addPage([600, 800]).drawText(`Page ${i + 1}`, { x: 50, y: 700, size: 20, font });
  doc.setTitle('Original');
  return doc.save();
}

async function makeForm(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  const form = doc.getForm();
  form.createTextField('fullName').addToPage(page, { x: 50, y: 700, width: 200, height: 24 });
  const agree = form.createCheckBox('agree');
  agree.addToPage(page, { x: 50, y: 650, width: 16, height: 16 });
  const color = form.createDropdown('color');
  color.addOptions(['Red', 'Blue']);
  color.addToPage(page, { x: 50, y: 600, width: 120, height: 24 });
  return doc.save();
}

it('crops the visible page box by the margins', async () => {
  const out = await PDFDocument.load(await cropPdf(await makePdf(), { top: 10, right: 20, bottom: 30, left: 40 }, '1'));
  const box = out.getPage(0).getCropBox();
  expect(box).toMatchObject({ x: 40, y: 30, width: 540, height: 760 });
  expect(out.getPage(1).getCropBox().width).toBe(600);
  await expect(cropPdf(await makePdf(), { top: 500, right: 0, bottom: 500, left: 0 })).rejects.toBeInstanceOf(ToolInputError);
});

it('edits and strips metadata', async () => {
  const { bytes, changed } = await editMetadata(await makePdf(), { title: 'New title', author: 'Ada' });
  expect(changed).toEqual(['title', 'author']);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  expect(doc.getTitle()).toBe('New title');
  expect(doc.getAuthor()).toBe('Ada');
  const stripped = await PDFDocument.load(await stripMetadata(bytes), { updateMetadata: false });
  expect(stripped.getTitle()).toBeUndefined();
});

it('lists, fills and flattens form fields', async () => {
  const pdf = await makeForm();
  const list = await processForm(pdf, 'list');
  expect(list.isReport).toBe(true);
  expect(new TextDecoder().decode(list.bytes)).toContain('fullName  [text]');

  const filled = await processForm(pdf, 'fill', 'fullName=Ada Lovelace; agree=yes\ncolor=blue');
  const form = (await PDFDocument.load(filled.bytes)).getForm();
  expect(form.getTextField('fullName').getText()).toBe('Ada Lovelace');
  expect(form.getCheckBox('agree').isChecked()).toBe(true);
  expect(form.getDropdown('color').getSelected()).toEqual(['Blue']);

  const flat = await processForm(pdf, 'fill', 'fullName=Ada', true);
  expect((await PDFDocument.load(flat.bytes)).getForm().getFields()).toHaveLength(0);
  await expect(processForm(pdf, 'fill', 'nope=1')).rejects.toThrow('no field called "nope"');
  await expect(processForm(await makePdf(), 'list')).rejects.toThrow('no interactive form fields');
});

it('signs the last page with a typed name and an audit line', async () => {
  const pdf = await makePdf(3);
  const out = await signPdf(pdf, { mode: 'type', name: 'Ada Lovelace', x: 58, y: 12, width: 28, audit: true }, 'ab'.repeat(32));
  expect((await PDFDocument.load(out)).getPageCount()).toBe(3);
  expect(out.length).toBeGreaterThan(pdf.length);
  await expect(signPdf(pdf, { mode: 'type', name: '', x: 0, y: 0, width: 20, audit: false }, '')).rejects.toThrow('Enter the name');
  await expect(signPdf(pdf, { mode: 'type', name: 'A', page: 9, x: 0, y: 0, width: 20, audit: false }, '')).rejects.toThrow('3 pages');
});

it('repairs a PDF with junk before the header', async () => {
  const pdf = await makePdf();
  const junk = new Uint8Array([1, 2, 3, 4, 5, ...pdf]);
  const { bytes, notes } = await repairPdf(junk);
  expect(notes[0]).toMatch(/removed 5 junk bytes/);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  await expect(repairPdf(new TextEncoder().encode('hello'))).rejects.toThrow('No PDF header');
});
