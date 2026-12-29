import { useMemo, useRef, useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import DocumentScanner, { ScanDocumentResponseStatus } from 'react-native-document-scanner-plugin';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { ArrowDown, ArrowUp, Camera, ExternalLink, FilePlus2, Film, Images, Play, ScanLine, UploadCloud, X } from 'lucide-react-native';
import { defaults, useTool, type MobileTool } from '@/tools/catalog';
import { NeedsServer, runTool, type RunResult } from '@/engines/run';
import { runRemote, RemoteError, type Progress } from '@/engines/remote';
import { ToolInputError } from '@/engines/pdf';
import { addHistory, mimeOf, type Picked } from '@/files';
import { useLicence } from '@/licence/LicenceContext';
import { ResultView } from '@/components/ResultView';
import { QrMaker, QrScanner } from '@/components/QrTools';
import { AnimatedLogo } from '@/brand/Logo';
import { CAN_LINK_TO_PRICING, SITE_URL } from '@/config';
import { Button, Card, formatBytes, IconTile, LockedPanel, Notice, OptionsForm, ProgressRing, Reveal, Screen, T } from '@/ui';
import { radius, space, useColors } from '@/theme';

const ORDER_MATTERS = new Set(['merge', 'images-to-pdf', 'scan-to-pdf', 'heic-to-pdf', 'compare-pdf']);

const fromAssets = (assets: DocumentPicker.DocumentPickerAsset[]): Picked[] => assets.map((a) => ({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? mimeOf(a.name), size: a.size }));

async function pickDocuments(type: string | string[], multiple: boolean): Promise<Picked[]> {
  const r = await DocumentPicker.getDocumentAsync({ type, multiple, copyToCacheDirectory: true });
  return r.canceled ? [] : fromAssets(r.assets);
}

/** Any file, then checked against the tool's formats (Android can't filter Office/e-book types reliably). */
async function pickFiles(tool: MobileTool, multiple: boolean): Promise<Picked[]> {
  const picked = await pickDocuments('*/*', multiple);
  if (tool.extensions.length === 0) return picked;
  const ok = picked.filter((p) => tool.extensions.includes(p.name.split('.').pop()?.toLowerCase() ?? ''));
  if (ok.length < picked.length) {
    Alert.alert('Some files were skipped', `${tool.name} accepts ${tool.extensions.map((e) => `.${e}`).join(', ')} files.`);
  }
  return ok;
}

/** Videos from the gallery (media tools run on the server, which takes videos up to its upload limit). */
async function pickVideos(multiple: boolean): Promise<Picked[]> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Allow photo and video access in Settings to choose videos.');
    return [];
  }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: multiple, quality: 1 });
  return r.canceled
    ? []
    : r.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `video-${Date.now()}-${i + 1}.mp4`, mimeType: a.mimeType ?? 'video/mp4', size: a.fileSize }));
}

async function pickPhotos(multiple: boolean, camera = false): Promise<Picked[]> {
  const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert(camera ? 'Allow camera access in Settings to take photos.' : 'Allow photo access in Settings to choose photos.');
    return [];
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsMultipleSelection: multiple && !camera, quality: 1 };
  const r = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return r.canceled
    ? []
    : r.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}-${i + 1}.jpg`, mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize }));
}

async function scanDocuments(): Promise<Picked[]> {
  const { scannedImages, status } = await DocumentScanner.scanDocument({ croppedImageQuality: 90 });
  if (status === ScanDocumentResponseStatus.Cancel || !scannedImages) return [];
  return scannedImages.map((uri, i) => ({ uri, name: `scan-${i + 1}.jpg`, mimeType: 'image/jpeg' }));
}

function IconButton({ label, icon: Icon, onPress }: { label: string; icon: typeof X; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityLabel={label} hitSlop={8} onPress={onPress} style={{ padding: 6 }}>
      <Icon color={c.textMuted} size={18} />
    </Pressable>
  );
}

function FileList({ files, setFiles, reorder }: { files: Picked[]; setFiles: (f: Picked[]) => void; reorder: boolean }) {
  const c = useColors();
  const move = (i: number, d: number) => {
    const next = [...files];
    const [item] = next.splice(i, 1);
    next.splice(i + d, 0, item!);
    setFiles(next);
  };
  return (
    <View style={{ gap: space.sm }}>
      {files.map((f, i) => (
        <Animated.View
          key={`${f.uri}-${i}`}
          entering={FadeInDown.duration(280)}
          exiting={FadeOut.duration(180)}
          layout={LinearTransition.duration(220)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.cardMuted, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: space.sm, paddingLeft: space.md }}
        >
          <T size={13} weight="800" color={c.brand}>{i + 1}</T>
          <View style={{ flex: 1 }}>
            <T size={14} weight="600" lines={1}>{f.name}</T>
            {f.size ? <T size={12} muted>{formatBytes(f.size)}</T> : null}
          </View>
          {reorder && i > 0 && <IconButton label="Move up" icon={ArrowUp} onPress={() => move(i, -1)} />}
          {reorder && i < files.length - 1 && <IconButton label="Move down" icon={ArrowDown} onPress={() => move(i, 1)} />}
          <IconButton label={`Remove ${f.name}`} icon={X} onPress={() => setFiles(files.filter((_, j) => j !== i))} />
        </Animated.View>
      ))}
    </View>
  );
}

const STAGE_LABEL: Record<Progress['stage'] | 'local', string> = {
  local: 'Working on your phone…',
  upload: 'Uploading securely…',
  queued: 'Waiting for the server…',
  processing: 'Processing…',
  download: 'Downloading the result…',
};

/** The website's ProcessingView: animated logo inside a gradient progress ring. */
function Processing({ progress, onCancel }: { progress: Progress | { stage: 'local'; percent: number }; onCancel?: () => void }) {
  return (
    <Animated.View entering={FadeIn.duration(250)}>
      <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
        <ProgressRing progress={progress.percent} size={168}>
          <AnimatedLogo size={58} loop />
        </ProgressRing>
        <T size={22} weight="800" center>{Math.round(progress.percent)}%</T>
        <T muted center>{STAGE_LABEL[progress.stage]}</T>
        {onCancel && <Button title="Cancel" variant="secondary" icon={X} small onPress={onCancel} />}
      </Card>
    </Animated.View>
  );
}

function Header({ tool }: { tool: MobileTool }) {
  return (
    <Reveal>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <IconTile icon={tool.icon} size={56} />
        <View style={{ flex: 1 }}>
          <T size={22} weight="800">{tool.name}</T>
        </View>
      </View>
      <T muted style={{ marginTop: space.md }}>{tool.description}</T>
    </Reveal>
  );
}

export default function ToolScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tool = useTool(id);
  const c = useColors();
  const { status, auth, signedIn } = useLicence();
  const [files, setFiles] = useState<Picked[]>([]);
  const [edited, setValues] = useState<Record<string, string>>({});
  // Defaults under what the user changed (server fields can arrive after the screen opens).
  const values = useMemo(() => ({ ...(tool ? defaults(tool) : {}), ...edited }), [tool, edited]);
  const [progress, setProgress] = useState<Progress | { stage: 'local'; percent: number } | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const abort = useRef<AbortController | null>(null);
  const setValue = (name: string, value: string) => setValues((v) => ({ ...v, [name]: value }));
  const multiple = (tool?.maxFiles ?? 1) > 1;
  const needsFiles = (tool?.minFiles ?? 1) > 0;
  const enough = useMemo(() => files.length >= Math.max(needsFiles ? 1 : 0, tool?.minFiles ?? 1), [files, tool, needsFiles]);
  const busy = progress !== null;

  if (!tool) return <Screen><T>Unknown tool.</T></Screen>;
  const header = <Stack.Screen options={{ title: '' }} />;
  if (status.kind === 'locked') return <Screen>{header}<LockedPanel status={status} /></Screen>;

  if (tool.mode === 'web') {
    return (
      <Screen>
        {header}
        <Header tool={tool} />
        <Card>
          <T>This tool needs the full-screen editor on the website, where you can click and type on the page itself.</T>
          <Button title="Open on flipmyfile.space" icon={ExternalLink} onPress={() => void Linking.openURL(`${SITE_URL}/${tool.slug}`)} />
        </Card>
      </Screen>
    );
  }
  if (tool.input === 'none' && tool.mode === 'offline') {
    return <Screen>{header}<Header tool={tool} /><QrMaker tool={tool} values={values} setValue={setValue} /></Screen>;
  }
  if (tool.input === 'camera-qr') {
    return <Screen>{header}<Header tool={tool} /><QrScanner /></Screen>;
  }

  const add = async (pick: Promise<Picked[]>) => {
    try {
      const picked = await pick;
      if (picked.length === 0) return;
      setResult(null);
      setError(null);
      setFiles((f) => (multiple ? [...f, ...picked] : picked).slice(0, tool.maxFiles || undefined));
    } catch (err) {
      setError({ message: err instanceof Error ? err.message : 'Couldn’t open the files.' });
    }
  };

  const run = async () => {
    setError(null);
    setResult(null);
    let creep: ReturnType<typeof setInterval> | undefined;
    try {
      const online = async () => {
        abort.current = new AbortController();
        return runRemote(tool, files, values, await auth(), setProgress, abort.current.signal);
      };
      let out: RunResult;
      if (tool.mode === 'online') out = await online();
      else {
        // On-device engines don't report progress: ease towards 90% while they work.
        setProgress({ stage: 'local', percent: 4 });
        creep = setInterval(() => setProgress((p) => (p && p.stage === 'local' ? { stage: 'local', percent: p.percent + (90 - p.percent) * 0.08 } : p)), 160);
        try {
          out = await runTool(tool.id, files, values);
          setProgress({ stage: 'local', percent: 100 });
        } catch (err) {
          // This file type or option is one the phone can't handle: let the server do it.
          if (!(err instanceof NeedsServer)) throw err;
          clearInterval(creep);
          creep = undefined;
          out = await online();
        }
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setResult(out);
      await addHistory({ id: `${Date.now()}`, toolId: tool.id, toolName: tool.name, createdAt: Date.now(), files: out.files, text: out.text, note: out.note ?? out.details?.slice(0, 3).map((d) => d.value.replace(/ \(.*\)$/, '')).join(' · ') });
    } catch (err) {
      if (err instanceof RemoteError && err.code === 'cancelled') return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      if (err instanceof RemoteError) setError({ message: err.message, code: err.code });
      else setError({ message: err instanceof ToolInputError ? err.message : `Something went wrong: ${err instanceof Error ? err.message : 'please try again'}.` });
    } finally {
      if (creep) clearInterval(creep);
      abort.current = null;
      setProgress(null);
    }
  };

  const pickers = (
    <View style={{ gap: space.sm }}>
      {tool.input === 'pdf' && <Button title={files.length ? 'Add PDFs' : multiple ? 'Choose PDFs' : 'Choose a PDF'} icon={FilePlus2} variant={files.length ? 'secondary' : 'primary'} onPress={() => void add(pickDocuments('application/pdf', multiple))} />}
      {tool.input === 'scanner' && <Button title={files.length ? 'Scan more pages' : 'Scan a document'} icon={ScanLine} variant={files.length ? 'secondary' : 'primary'} onPress={() => void add(scanDocuments())} />}
      {(tool.input === 'images' || tool.input === 'scanner') && (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}><Button title="Photos" icon={Images} variant={tool.input === 'images' && !files.length ? 'primary' : 'secondary'} onPress={() => void add(pickPhotos(multiple))} /></View>
          <View style={{ flex: 1 }}><Button title="Camera" icon={Camera} variant="secondary" onPress={() => void add(pickPhotos(false, true))} /></View>
        </View>
      )}
      {tool.input === 'images' && <Button title="Image files" icon={FilePlus2} variant="secondary" onPress={() => void add(pickDocuments(['image/*'], multiple))} />}
      {tool.input === 'media' && (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}><Button title="Videos" icon={Film} variant={files.length ? 'secondary' : 'primary'} onPress={() => void add(pickVideos(multiple))} /></View>
          <View style={{ flex: 1 }}><Button title="Files" icon={FilePlus2} variant="secondary" onPress={() => void add(pickFiles(tool, multiple))} /></View>
        </View>
      )}
      {tool.input === 'files' && <Button title={files.length ? 'Add files' : multiple ? 'Choose files' : 'Choose a file'} icon={FilePlus2} variant={files.length ? 'secondary' : 'primary'} onPress={() => void add(pickFiles(tool, multiple))} />}
    </View>
  );

  const limitReached = error?.code === 'free_limit_reached';

  return (
    <Screen>
      {header}
      <Header tool={tool} />

      {needsFiles && !busy && !result && (
        <Reveal index={1}>
          <View style={{ borderRadius: radius.xl, borderWidth: 1.5, borderStyle: 'dashed', borderColor: files.length ? c.border : c.brand, backgroundColor: files.length ? c.card : c.brandSoft, padding: space.lg, gap: space.md }}>
            {files.length === 0 && (
              <View style={{ alignItems: 'center', gap: 6, paddingVertical: space.sm }}>
                <UploadCloud size={30} color={c.brand} />
                <T weight="700" center>{tool.input === 'scanner' ? 'Scan pages or pick photos' : multiple ? 'Pick your files' : 'Pick a file'}</T>
                {tool.extensions.length > 0 && tool.input === 'files' && <T size={12.5} muted center>{tool.extensions.map((e) => e.toUpperCase()).join(' · ')}</T>}
              </View>
            )}
            {files.length > 0 && <FileList files={files} setFiles={setFiles} reorder={ORDER_MATTERS.has(tool.id)} />}
            {pickers}
            {tool.minFiles > 1 && files.length < tool.minFiles && <T muted size={13} center>Add at least {tool.minFiles} files.</T>}
          </View>
        </Reveal>
      )}

      {tool.fields.length > 0 && (files.length > 0 || !needsFiles) && !busy && !result && (
        <Reveal index={2}>
          <Card>
            <OptionsForm fields={tool.fields} values={values} onChange={setValue} />
          </Card>
        </Reveal>
      )}

      {error && !limitReached ? <Notice tone="danger">{error.message}</Notice> : null}
      {limitReached && (
        <Card>
          <T size={18} weight="800">Free online files used up this month</T>
          <T muted>{error!.message}</T>
          <T muted size={13.5}>Offline tools keep working. Sign in with an account that has a plan for unlimited online tools.</T>
          {!signedIn && <Button title="Sign in" onPress={() => router.push('/account')} />}
          {CAN_LINK_TO_PRICING && <Button title="See plans" variant="secondary" onPress={() => void Linking.openURL(`${SITE_URL}/pricing`)} />}
        </Card>
      )}

      {busy && <Processing progress={progress!} onCancel={tool.mode === 'online' ? () => abort.current?.abort() : undefined} />}

      {!busy && !result && (files.length > 0 || !needsFiles) && (
        <Reveal index={3}>
          <Button title={tool.name} icon={Play} disabled={!enough} onPress={() => void run()} />
        </Reveal>
      )}

      {result && <ResultView files={result.files} text={result.text} note={result.note} details={result.details} zipName={`${tool.id}.zip`} />}
      {result && <Button title="Start over" variant="secondary" onPress={() => { setResult(null); setFiles([]); }} />}
    </Screen>
  );
}
