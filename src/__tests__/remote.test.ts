jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    size = 1234;
    constructor(...parts: unknown[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
    }
    async text() {
      return 'Summary text';
    }
    static downloadFileAsync = jest.fn(async (_url: string, dest: unknown) => dest);
  }
  class Directory {
    uri = 'file:///results/run';
    exists = true;
    create() {}
  }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' } } };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));

import { File } from 'expo-file-system';
import { runRemote, RemoteError } from '../engines/remote';
import { TOOL_BY_ID } from '../tools/catalog';

const auth = { clientId: 'm-0123456789abcdef0123', token: 'tok' };
const word = TOOL_BY_ID['word-to-pdf']!;
const input = [{ uri: 'file:///a.docx', name: 'a.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }];
type Captured = { headers: Record<string, string>; url?: string };

/** A fake XMLHttpRequest answering the upload with `status` and `body` (status 0 = network error). */
function fakeXhr(status: number, body: unknown, captured: Captured) {
  return class {
    upload = { onprogress: null as null | ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) };
    status = 0;
    response: unknown = null;
    responseType = '';
    timeout = 0;
    onload: null | (() => void) = null;
    onerror: null | (() => void) = null;
    ontimeout: null | (() => void) = null;
    onabort: null | (() => void) = null;
    open(_m: string, url: string) {
      captured.url = url;
    }
    setRequestHeader(k: string, v: string) {
      captured.headers[k] = v;
    }
    send() {
      this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 1 });
      this.status = status;
      this.response = body;
      setTimeout(() => (status === 0 ? this.onerror?.() : this.onload?.()), 0);
    }
    abort() {}
  };
}

const setXhr = (x: unknown) => ((global as unknown as { XMLHttpRequest: unknown }).XMLHttpRequest = x);
const job = (over: object) => ({ id: 'job-1', toolId: 'word-to-pdf', status: 'queued', progress: 0, ...over });

beforeEach(() => (File.downloadFileAsync as unknown as jest.Mock).mockClear());

it('uploads with the client id and token, polls, and downloads the result', async () => {
  const captured: Captured = { headers: {} };
  setXhr(fakeXhr(202, { ok: true, data: job({}) }, captured));
  const done = job({
    status: 'completed',
    progress: 100,
    output: { filename: 'a.pdf', contentType: 'application/pdf', sizeBytes: 1234 },
    download: { url: '/api/jobs/job-1/download?token=x', expiresAt: '' },
  });
  global.fetch = jest.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, data: done }) }) as unknown as typeof fetch;

  const stages: string[] = [];
  const out = await runRemote(word, input, {}, auth, (p) => stages.push(p.stage));

  expect(captured.url).toMatch(/\/api\/jobs\/word-to-pdf$/);
  expect(captured.headers).toMatchObject({ 'X-Client-Id': auth.clientId, Authorization: 'Bearer tok' });
  expect((File.downloadFileAsync as unknown as jest.Mock).mock.calls[0][0]).toMatch(/\/api\/jobs\/job-1\/download\?token=x$/);
  expect(out.files[0]).toMatchObject({ name: 'a.pdf', mime: 'application/pdf' });
  expect(stages).toEqual(expect.arrayContaining(['upload', 'queued', 'download']));
});

it('reports the free allowance being used up', async () => {
  setXhr(fakeXhr(402, { ok: false, error: { code: 'free_limit_reached', message: 'You have used your 100 free files this month.' } }, { headers: {} }));
  await expect(runRemote(word, input, {}, auth, () => {})).rejects.toMatchObject({ code: 'free_limit_reached', status: 402 });
});

it('says the tool needs internet when the server cannot be reached', async () => {
  setXhr(fakeXhr(0, null, { headers: {} }));
  const err = await runRemote(word, input, {}, auth, () => {}).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(RemoteError);
  expect((err as RemoteError).code).toBe('offline');
});

it('surfaces a failed job message', async () => {
  setXhr(fakeXhr(202, { ok: true, data: job({}) }, { headers: {} }));
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, data: job({ status: 'failed', error: { code: 'conversion_failed', message: 'This document could not be converted.' } }) }) }) as unknown as typeof fetch;
  await expect(runRemote(word, input, {}, auth, () => {})).rejects.toMatchObject({ code: 'conversion_failed', message: 'This document could not be converted.' });
});
