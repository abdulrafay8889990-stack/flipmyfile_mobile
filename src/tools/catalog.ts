import { useEffect, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  Clapperboard,
  ClipboardList,
  Film,
  Minimize2,
  Music,
  Scaling,
  Combine,
  Crop,
  EyeOff,
  FileArchive,
  FileCheck2,
  FileCode2,
  FileImage,
  FileMinus2,
  FileOutput,
  FileText,
  GitCompare,
  Globe,
  Hash,
  Images,
  Info,
  Languages,
  LayoutGrid,
  Lock,
  LockOpen,
  type LucideIcon,
  PenLine,
  Pencil,
  Presentation,
  QrCode,
  RefreshCcw,
  Repeat,
  RotateCw,
  ScanLine,
  ScanQrCode,
  ScanText,
  Scissors,
  Shapes,
  Sheet,
  Sparkles,
  Stamp,
  Wrench,
} from 'lucide-react-native';
import { API_URL } from '@/config';
import registry from './registry.json';

/** The web registry's field shape (exported from packages/shared/src/tools.ts). */
export interface ToolField {
  name: string;
  label: string;
  type: 'select' | 'text' | 'number' | 'textarea' | 'password';
  options?: { value: string; label: string; hint?: string }[];
  defaultValue?: string | number;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  help?: string;
  showWhen?: { field: string; equals: string | string[] };
}

/**
 * - offline: runs on the phone (src/engines/run.ts), no internet, never uploaded.
 * - online: sent to the FlipMyFile server like on the website (src/engines/remote.ts); files are
 *   deleted after processing. Counts toward the free monthly allowance unless the account has a plan.
 * - web: needs the website's visual editor; the app opens the tool's page.
 */
export type ToolMode = 'offline' | 'online' | 'web';

export interface MobileTool {
  id: string;
  slug: string;
  name: string;
  description: string;
  mode: ToolMode;
  /** What the picker opens ("media": videos from the gallery, or audio/video files). */
  input: 'pdf' | 'images' | 'scanner' | 'files' | 'media' | 'none' | 'camera-qr';
  /** Accepted extensions (lower case, no dot) for the generic file picker; empty = anything. */
  extensions: string[];
  minFiles: number;
  maxFiles: number;
  output: string;
  fields: ToolField[];
  category: string;
  icon: LucideIcon;
}

export interface Category {
  id: string;
  name: string;
  description: string;
}

type RegistryTool = (typeof registry.tools)[number];

/**
 * Tools with an on-device engine (src/engines/run.ts and QrTools). An engine may still hand one
 * file type or option to the server (NeedsServer), e.g. an old .doc file or AVIF output.
 */
const OFFLINE = new Set([
  'merge', 'split', 'extract-pages', 'remove-pages', 'organize', 'rotate', 'page-numbers', 'watermark',
  'crop-pdf', 'pdf-metadata', 'pdf-forms', 'sign-pdf', 'repair-pdf', 'compress',
  'images-to-pdf', 'scan-to-pdf', 'heic-to-pdf', 'word-to-pdf', 'docx-to-pdf', 'excel-to-pdf', 'html-to-pdf',
  'pdf-to-jpg', 'pdf-converter', 'document-converter', 'ocr-pdf', 'pdf-to-markdown', 'extract-text',
  'convert-image', 'webp-to-png', 'webp-to-jpg', 'jfif-to-png', 'heic-to-jpg', 'heic-to-png', 'ocr-image', 'text-to-qr',
  'compress-image', 'resize-image',
]);
/** Tools that need the website's visual editor. */
const WEB_ONLY = new Set(['edit-pdf']);

const ICONS: Record<string, LucideIcon> = {
  merge: Combine, split: Scissors, 'extract-pages': FileOutput, 'remove-pages': FileMinus2, organize: LayoutGrid,
  rotate: RotateCw, 'page-numbers': Hash, watermark: Stamp, 'images-to-pdf': Images, 'pdf-to-jpg': FileImage,
  compress: FileArchive, 'word-to-pdf': FileText, 'docx-to-pdf': FileText, 'powerpoint-to-pdf': Presentation,
  'excel-to-pdf': Sheet, 'pdf-to-word': FileText, 'pdf-to-powerpoint': Presentation, 'pdf-to-excel': Sheet,
  'ocr-pdf': ScanText, 'html-to-pdf': Globe, 'protect-pdf': Lock, 'unlock-pdf': LockOpen, 'extract-text': ScanText,
  'text-to-qr': QrCode, 'scan-qr': ScanQrCode, 'convert-image': RefreshCcw, 'image-to-svg': Shapes, 'png-to-svg': Shapes,
  'crop-pdf': Crop, 'ocr-image': ScanText, 'repair-pdf': Wrench, 'redact-pdf': EyeOff, 'pdf-to-pdfa': FileCheck2,
  'compare-pdf': GitCompare, 'sign-pdf': PenLine, 'summarize-pdf': Sparkles, 'translate-pdf': Languages,
  'pdf-to-markdown': FileCode2, 'pdf-forms': ClipboardList, 'edit-pdf': Pencil, 'scan-to-pdf': ScanLine,
  'pdf-metadata': Info, 'svg-converter': Shapes, 'pdf-converter': Repeat, 'document-converter': Repeat,
  'ebook-converter': BookOpen, 'webp-to-png': FileImage, 'webp-to-jpg': FileImage, 'jfif-to-png': FileImage,
  'heic-to-jpg': FileImage, 'heic-to-png': FileImage, 'heic-to-pdf': Images, 'pdf-to-epub': BookOpen, 'epub-to-pdf': BookOpen,
  'compress-image': Minimize2, 'resize-image': Scaling, 'video-converter': Clapperboard, 'audio-converter': Music,
  'extract-audio': AudioLines, 'trim-media': Scissors, 'compress-video': Minimize2, 'video-to-gif': Film,
};

/**
 * Every website option stays available: what the phone can't do itself goes to the server.
 * Only the QR maker (drawn on screen, no engine) keeps to what it can draw.
 */
function adjust(id: string, fields: ToolField[]): ToolField[] {
  if (id !== 'text-to-qr') return fields;
  return fields.map((f) => (f.name === 'format' && f.options ? { ...f, options: f.options.filter((o) => o.value === 'png'), defaultValue: 'png' } : f));
}

const accepts = (t: { accept: string }) => t.accept.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean);
const isPdfOnly = (a: string[]) => a.length > 0 && a.every((x) => x === 'application/pdf' || x === '.pdf');
const isImageOnly = (a: string[]) => a.length > 0 && a.every((x) => x.startsWith('image/') || /^\.(jfif|jpe?g|png|webp|heic|heif|gif|avif|tiff?)$/.test(x));

/** Extensions for the generic picker's check (from `.ext` entries and well-known MIME types). */
const MIME_EXT: Record<string, string[]> = {
  'application/pdf': ['pdf'], 'application/epub+zip': ['epub'], 'image/svg+xml': ['svg'], 'image/jpeg': ['jpg', 'jpeg', 'jfif'],
  'image/png': ['png'], 'image/webp': ['webp'], 'image/heic': ['heic'], 'image/heif': ['heif'], 'image/pjpeg': ['jpg', 'jpeg'],
};
const VIDEO_EXT = ['mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'flv', '3gp', 'ts', 'mts', 'm2ts', 'mpg', 'mpeg'];
const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'oga', 'opus', 'wma', 'amr', 'aiff', 'aif'];
const extensionsOf = (a: string[]) =>
  [...new Set(a.flatMap((x) => (x === 'video/*' ? VIDEO_EXT : x === 'audio/*' ? AUDIO_EXT : x.startsWith('.') ? [x.slice(1)] : (MIME_EXT[x] ?? []))))];
const isMedia = (a: string[]) => a.some((x) => x === 'video/*' || x === 'audio/*');

function inputOf(t: RegistryTool, a: string[]): MobileTool['input'] {
  if (t.id === 'scan-to-pdf') return 'scanner';
  if (t.minFiles === 0) return 'none';
  if (isMedia(a)) return 'media';
  if (isPdfOnly(a)) return 'pdf';
  if (isImageOnly(a)) return 'images';
  return 'files';
}

function fromRegistry(t: RegistryTool, categoryOf: Record<string, string>): MobileTool {
  const a = accepts(t);
  const mode: ToolMode = OFFLINE.has(t.id) ? 'offline' : WEB_ONLY.has(t.id) ? 'web' : 'online';
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    description: t.description,
    mode,
    input: inputOf(t, a),
    extensions: extensionsOf(a),
    minFiles: t.id === 'scan-to-pdf' ? 1 : t.minFiles,
    maxFiles: t.maxFiles,
    output: t.output,
    fields: mode === 'offline' ? adjust(t.id, t.fields as ToolField[]) : (t.fields as ToolField[]),
    category: categoryOf[t.id] ?? 'organize',
    icon: ICONS[t.id] ?? FileOutput,
  };
}

const categoryOf: Record<string, string> = {};
for (const cat of registry.categories) for (const id of cat.tools) categoryOf[id] ??= cat.id;

export const CATEGORIES: Category[] = registry.categories.map(({ id, name, description }) => ({ id, name, description }));

const SCAN_QR: MobileTool = {
  id: 'scan-qr',
  slug: 'qr-code-generator',
  name: 'Scan QR Code',
  description: 'Point the camera at a QR code to read the link or text inside.',
  mode: 'offline',
  input: 'camera-qr',
  extensions: [],
  minFiles: 0,
  maxFiles: 0,
  output: 'txt',
  fields: [],
  category: 'images',
  icon: ScanQrCode,
};

/** Every tool, offline ones first within each category (they work anywhere). */
const BASE: MobileTool[] = [...registry.tools.map((t) => fromRegistry(t, categoryOf)), SCAN_QR];
const rank = (t: MobileTool) => (t.mode === 'offline' ? 0 : t.mode === 'online' ? 1 : 2);
const sortTools = (list: MobileTool[]) => [...list].sort((x, y) => rank(x) - rank(y));

export const TOOLS: MobileTool[] = sortTools(BASE);
export const TOOL_BY_ID: Record<string, MobileTool> = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

// ── Live availability from the server (GET /api/tools) ────────────────────
// Online tools the server can't run right now are hidden and their choices narrowed, exactly as
// the website does. Offline tools never depend on this.

type ServerTool = { id: string; fields: ToolField[] };
let live: Map<string, ServerTool> | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

async function loadServerCatalog() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(`${API_URL}/api/tools`, { signal: ctrl.signal });
    clearTimeout(timer);
    const body = (await res.json()) as { ok: boolean; data?: ServerTool[] };
    if (body.ok && body.data) {
      live = new Map(body.data.map((t) => [t.id, t]));
      listeners.forEach((l) => l());
    }
  } catch {
    // Offline: show every tool; an online one says it needs internet when run.
  } finally {
    loading = null;
  }
}

function applyLive(tool: MobileTool): MobileTool | null {
  if (!live || tool.mode !== 'online') return tool;
  const server = live.get(tool.id);
  return server ? { ...tool, fields: server.fields } : null;
}

/** The catalog, narrowed to what the server can run once it has answered. */
export function useCatalog(): MobileTool[] {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    if (!live && !loading) loading = loadServerCatalog();
    return () => void listeners.delete(l);
  }, []);
  return TOOLS.map(applyLive).filter((t): t is MobileTool => t !== null);
}

export function useTool(id: string | undefined): MobileTool | undefined {
  const list = useCatalog();
  return list.find((t) => t.id === id) ?? (id ? TOOL_BY_ID[id] : undefined);
}

/** Default option values, as the website sets them. */
export function defaults(tool: MobileTool): Record<string, string> {
  return Object.fromEntries(tool.fields.map((f) => [f.name, f.defaultValue === undefined ? '' : String(f.defaultValue)]));
}

/** Whether a field is shown, given the other values (showWhen). */
export function visible(field: ToolField, values: Record<string, string>): boolean {
  if (!field.showWhen) return true;
  const want = field.showWhen.equals;
  const value = values[field.showWhen.field] ?? '';
  return Array.isArray(want) ? want.includes(value) : value === want;
}

/** Short labels for the category chips. */
export const CATEGORY_SHORT: Record<string, string> = {
  organize: 'Organize',
  optimize: 'Optimize',
  'convert-to': 'To PDF',
  'convert-from': 'From PDF',
  edit: 'Edit',
  security: 'Security',
  intelligence: 'AI',
  'image-converter': 'Images',
  converters: 'Converters',
  images: 'Text & QR',
  'image-tools': 'Compress',
  'media-convert': 'Video & Audio',
  'media-edit': 'Edit Media',
};
