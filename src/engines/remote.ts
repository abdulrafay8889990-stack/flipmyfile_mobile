import { File } from 'expo-file-system';
import { API_URL } from '@/config';
import { mimeOf, newRunFolder, type Picked, type SavedFile } from '@/files';
import { visible, type MobileTool } from '@/tools/catalog';
import type { RunResult } from './run';

/**
 * Online tools: the same job API the website uses (backend/src/routes/jobs.routes.ts).
 *   POST /api/jobs/:toolId (multipart: options, then `files`) → 202 JobView
 *   GET  /api/jobs/:id → poll until completed | failed | cancelled | expired
 *   GET  download.url (relative, signed) → the result
 *   DELETE /api/jobs/:id → cancel and delete the files
 * X-Client-Id identifies this phone for the free monthly allowance; a signed-in account with a plan
 * (owner or agent) is unlimited, exactly as on the website.
 */

export class RemoteError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

export interface RemoteAuth {
  clientId: string;
  token: string | null;
}

export type Stage = 'upload' | 'queued' | 'processing' | 'download';
export interface Progress {
  stage: Stage;
  /** 0–100 across the whole run. */
  percent: number;
}

interface JobView {
  id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired';
  progress: number;
  notice?: string;
  error?: { code: string; message: string };
  output?: { filename: string; contentType: string; sizeBytes: number; savingsPercent?: number };
  download?: { url: string; expiresAt: string };
}

interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

const OFFLINE_MESSAGE = 'This tool runs on the FlipMyFile server and needs internet. Connect and try again.';
const POLL_MS = 900;
const MAX_WAIT_MS = 10 * 60_000;

const headers = (auth: RemoteAuth): Record<string, string> => ({
  'X-Client-Id': auth.clientId,
  ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
});

function fail(body: Envelope<unknown> | null, status: number): never {
  const code = body?.error?.code ?? (status === 0 ? 'offline' : 'server_error');
  const fallback = status === 0 ? OFFLINE_MESSAGE : 'The server couldn’t process this file. Please try again.';
  throw new RemoteError(code, body?.error?.message ?? fallback, status);
}

/** Upload with progress (fetch can't report upload progress). */
function upload(url: string, form: FormData, auth: RemoteAuth, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<JobView> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    for (const [k, v] of Object.entries(headers(auth))) xhr.setRequestHeader(k, v);
    xhr.responseType = 'json';
    xhr.timeout = 5 * 60_000;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      const body = (typeof xhr.response === 'string' ? safeJson(xhr.response) : xhr.response) as Envelope<JobView> | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.ok && body.data) resolve(body.data);
      else {
        try {
          fail(body, xhr.status);
        } catch (err) {
          reject(err);
        }
      }
    };
    xhr.onerror = () => reject(new RemoteError('offline', OFFLINE_MESSAGE));
    xhr.ontimeout = () => reject(new RemoteError('timeout', 'The upload took too long. Check your connection and try again.'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.onabort = () => reject(new RemoteError('cancelled', 'Cancelled.'));
    xhr.send(form);
  });
}

const safeJson = (s: string) => {
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return null;
  }
};

async function getJob(id: string, auth: RemoteAuth): Promise<JobView> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/jobs/${id}`, { headers: headers(auth) });
  } catch {
    throw new RemoteError('offline', OFFLINE_MESSAGE);
  }
  const body = (await res.json().catch(() => null)) as Envelope<JobView> | null;
  if (!res.ok || !body?.ok || !body.data) fail(body, res.status);
  return body.data;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const safeName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120) || 'result';

export async function runRemote(
  tool: MobileTool,
  inputs: Picked[],
  options: Record<string, string>,
  auth: RemoteAuth,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<RunResult> {
  const form = new FormData();
  // Option fields first (the server reads them before the files), only the ones on screen.
  for (const f of tool.fields) {
    const value = options[f.name];
    if (visible(f, options) && value !== undefined && value !== '') form.append(f.name, value);
  }
  for (const p of inputs) {
    // React Native's FormData takes { uri, name, type } for files.
    form.append('files', { uri: p.uri, name: p.name, type: p.mimeType || mimeOf(p.name) } as unknown as Blob);
  }

  onProgress({ stage: 'upload', percent: 2 });
  let job = await upload(`${API_URL}/api/jobs/${tool.id}`, form, auth, (f) => onProgress({ stage: 'upload', percent: 2 + f * 28 }), signal);

  const started = Date.now();
  try {
    while (job.status === 'queued' || job.status === 'processing') {
      if (signal?.aborted) throw new RemoteError('cancelled', 'Cancelled.');
      if (Date.now() - started > MAX_WAIT_MS) throw new RemoteError('timeout', 'This is taking too long. Please try again later.');
      onProgress({ stage: job.status, percent: 30 + Math.min(100, job.progress) * 0.6 });
      await sleep(POLL_MS);
      job = await getJob(job.id, auth);
    }
  } catch (err) {
    if (err instanceof RemoteError && err.code === 'cancelled') {
      void fetch(`${API_URL}/api/jobs/${job.id}`, { method: 'DELETE', headers: headers(auth) }).catch(() => {});
    }
    throw err;
  }

  if (job.status !== 'completed' || !job.output || !job.download) {
    throw new RemoteError(job.error?.code ?? job.status, job.error?.message ?? (job.status === 'expired' ? 'The result expired. Please run the tool again.' : 'The server couldn’t process this file.'));
  }

  onProgress({ stage: 'download', percent: 92 });
  const folder = newRunFolder();
  const name = safeName(job.output.filename);
  let file: File;
  try {
    file = await File.downloadFileAsync(`${API_URL}${job.download.url}`, new File(folder, name), { headers: headers(auth), idempotent: true });
  } catch {
    throw new RemoteError('offline', 'The result couldn’t be downloaded. Check your connection and try again.');
  }
  onProgress({ stage: 'download', percent: 100 });

  const saved: SavedFile = { name, uri: file.uri, size: file.size, mime: job.output.contentType || mimeOf(name) };
  const isText = /^text\//.test(saved.mime) || /\.(txt|md)$/i.test(name);
  const text = isText ? (await file.text()).trim() : undefined;
  const savings = job.output.savingsPercent;
  return {
    files: [saved],
    text: text || undefined,
    note: savings && savings > 0 ? `${Math.round(savings)}% smaller` : job.notice,
  };
}
