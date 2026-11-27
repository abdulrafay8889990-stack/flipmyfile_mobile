import { TOOLS, TOOL_BY_ID, CATEGORIES, defaults, visible } from '../tools/catalog';

describe('catalog', () => {
  it('lists every website tool plus the phone-only QR scanner', () => {
    expect(TOOLS).toHaveLength(62);
    expect(CATEGORIES).toHaveLength(13);
    expect(new Set(TOOLS.map((t) => t.id)).size).toBe(TOOLS.length);
  });

  it('runs most tools on the phone and the rest on the server', () => {
    const offline = TOOLS.filter((t) => t.mode === 'offline').map((t) => t.id);
    expect(offline.length).toBe(38);
    for (const id of ['merge', 'crop-pdf', 'sign-pdf', 'pdf-forms', 'word-to-pdf', 'excel-to-pdf', 'html-to-pdf', 'ocr-pdf', 'heic-to-jpg', 'scan-qr']) {
      expect(TOOL_BY_ID[id]!.mode).toBe('offline');
    }
    for (const id of ['powerpoint-to-pdf', 'pdf-to-word', 'summarize-pdf', 'protect-pdf']) expect(TOOL_BY_ID[id]!.mode).toBe('online');
    expect(TOOL_BY_ID['edit-pdf']!.mode).toBe('web');
    // Video and audio run on the server's FFmpeg; image compress/resize on the phone.
    expect(TOOL_BY_ID['video-converter']).toMatchObject({ mode: 'online', input: 'media' });
    expect(TOOL_BY_ID['video-converter']!.extensions).toEqual(expect.arrayContaining(['mp4', 'mov', 'mkv']));
    expect(TOOL_BY_ID['compress-image']!.mode).toBe('offline');
  });

  it('picks the right file picker from the accepted formats', () => {
    expect(TOOL_BY_ID['merge']!.input).toBe('pdf');
    expect(TOOL_BY_ID['heic-to-jpg']!.input).toBe('images');
    expect(TOOL_BY_ID['word-to-pdf']!.input).toBe('files');
    expect(TOOL_BY_ID['word-to-pdf']!.extensions).toEqual(expect.arrayContaining(['doc', 'docx', 'rtf', 'odt']));
    expect(TOOL_BY_ID['html-to-pdf']!.input).toBe('none');
    expect(TOOL_BY_ID['scan-to-pdf']!.input).toBe('scanner');
  });

  it('keeps every website option (the server covers what the phone cannot)', () => {
    const formats = TOOL_BY_ID['convert-image']!.fields.find((f) => f.name === 'format')!.options!.map((o) => o.value);
    expect(formats).toContain('avif');
  });

  it('fills defaults and follows showWhen', () => {
    const split = TOOL_BY_ID['split']!;
    const values = defaults(split);
    expect(values.mode).toBe('all');
    const ranges = split.fields.find((f) => f.name === 'ranges')!;
    expect(visible(ranges, values)).toBe(false);
    expect(visible(ranges, { ...values, mode: 'ranges' })).toBe(true);
  });
});
