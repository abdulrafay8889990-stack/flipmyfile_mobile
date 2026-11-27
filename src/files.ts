import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';

/** A file the user picked (copied into the app's cache by the picker). */
export interface Picked {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
}

/** A result kept on the phone until the user deletes it. */
export interface SavedFile {
  name: string;
  uri: string;
  size: number;
  mime: string;
}

export interface HistoryEntry {
  id: string;
  toolId: string;
  toolName: string;
  createdAt: number;
  files: SavedFile[];
  /** Recognised text (OCR) or a note shown with the result. */
  text?: string;
  note?: string;
}

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  zip: 'application/zip',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  html: 'text/html',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  heif: 'image/heif',
  gif: 'image/gif',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  jfif: 'image/jpeg',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odp: 'application/vnd.oasis.opendocument.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  epub: 'application/epub+zip',
  mobi: 'application/x-mobipocket-ebook',
  azw3: 'application/vnd.amazon.ebook',
};
export const mimeOf = (name: string) => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
export const baseName = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'file';

const results = () => {
  const dir = new Directory(Paths.document, 'results');
  if (!dir.exists) dir.create();
  return dir;
};

export async function readBytes(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}

/** A folder for one run's results. */
export function newRunFolder(): Directory {
  const dir = new Directory(results(), Crypto.randomUUID());
  dir.create();
  return dir;
}

export async function writeResult(folder: Directory, name: string, bytes: Uint8Array | string): Promise<SavedFile> {
  const file = new File(folder, name);
  file.create({ overwrite: true });
  await file.write(bytes);
  return { name, uri: file.uri, size: file.size, mime: mimeOf(name) };
}

/** Copy a file another module produced (image manipulator, PDF renderer) into the run folder. */
export async function adoptResult(folder: Directory, uri: string, name: string): Promise<SavedFile> {
  const src = new File(uri);
  const dst = new File(folder, name);
  if (dst.exists) dst.delete();
  await src.copy(dst);
  return { name, uri: dst.uri, size: dst.size, mime: mimeOf(name) };
}

// ── History ───────────────────────────────────────────────────────────────

const historyFile = () => new File(Paths.document, 'history.json');

export async function loadHistory(): Promise<HistoryEntry[]> {
  const file = historyFile();
  if (!file.exists) return [];
  try {
    return JSON.parse(await file.text()) as HistoryEntry[];
  } catch {
    return [];
  }
}

async function saveHistory(entries: HistoryEntry[]) {
  const file = historyFile();
  file.create({ overwrite: true });
  await file.write(JSON.stringify(entries.slice(0, 200)));
}

export async function addHistory(entry: HistoryEntry) {
  await saveHistory([entry, ...(await loadHistory())]);
}

export async function removeHistory(id: string) {
  const entries = await loadHistory();
  const entry = entries.find((e) => e.id === id);
  for (const f of entry?.files ?? []) {
    const file = new File(f.uri);
    if (file.exists) file.delete();
    const parent = file.parentDirectory;
    if (parent.exists && parent.list().length === 0) parent.delete();
  }
  await saveHistory(entries.filter((e) => e.id !== id));
}

export async function clearHistory() {
  const dir = new Directory(Paths.document, 'results');
  if (dir.exists) dir.delete();
  await saveHistory([]);
}
