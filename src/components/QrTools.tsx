import { useRef, useState } from 'react';
import { Linking, Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Camera, ExternalLink, Share2 } from 'lucide-react-native';
import { addHistory, newRunFolder, writeResult } from '@/files';
import { shareFile } from './ResultView';
import { Button, Card, Notice, OptionsForm, T } from '@/ui';
import type { MobileTool } from '@/tools/catalog';
import { space, useColors } from '@/theme';

interface QrRef {
  toDataURL(cb: (base64: string) => void): void;
}

/** Text to QR: a live preview; "Share" writes the PNG to History and opens the share sheet. */
export function QrMaker({ tool, values, setValue }: { tool: MobileTool; values: Record<string, string>; setValue: (n: string, v: string) => void }) {
  const ref = useRef<QrRef | null>(null);
  const text = values.text?.trim() ?? '';
  const size = Math.min(2048, Math.max(128, Number(values.size) || 512));
  const share = () =>
    ref.current?.toDataURL(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
      const file = await writeResult(newRunFolder(), 'qr-code.png', bytes);
      await addHistory({ id: file.uri, toolId: tool.id, toolName: tool.name, createdAt: Date.now(), files: [file] });
      await shareFile(file);
    });
  return (
    <>
      <Card>
        <OptionsForm fields={tool.fields} values={values} onChange={setValue} />
      </Card>
      <Card style={{ alignItems: 'center' }}>
        {text ? (
          <QRCode
            value={text}
            size={240}
            quietZone={Number(values.margin ?? 2) * 8}
            ecl={(values.correction as 'L' | 'M' | 'Q' | 'H') || 'M'}
            color={values.dark || '#171717'}
            backgroundColor={values.light || '#ffffff'}
            getRef={(r: unknown) => {
              ref.current = r as QrRef;
            }}
          />
        ) : (
          <T muted center>Type a link or some text above. Your QR code appears here.</T>
        )}
        {text ? <T muted size={12}>Saved as a {size}×{size}px PNG when you share it.</T> : null}
      </Card>
      <Button title="Share QR code" icon={Share2} disabled={!text} onPress={share} />
    </>
  );
}

/** Scan QR: the camera reads a code; links can be opened, anything can be shared. */
export function QrScanner() {
  const c = useColors();
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<string | null>(null);

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Card>
        <T weight="700" size={18}>Camera access needed</T>
        <T muted>FlipMyFile reads the QR code on your phone; nothing is uploaded.</T>
        <Button title="Allow camera" icon={Camera} onPress={() => void requestPermission()} />
      </Card>
    );
  }
  const isLink = result ? /^https?:\/\//i.test(result) : false;
  return (
    <View style={{ gap: space.lg }}>
      {!result && (
        <View style={{ height: 380, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
          <CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(r) => setResult(r.data)} />
        </View>
      )}
      {result ? (
        <Card>
          <T weight="700">QR code found</T>
          <T selectable style={{ backgroundColor: c.cardMuted, padding: space.md, borderRadius: 12 }}>{result}</T>
          {isLink && <Notice tone="warning">Only open links you trust.</Notice>}
          {isLink && <Button title="Open link" icon={ExternalLink} onPress={() => void Linking.openURL(result)} />}
          <Button title="Share" variant="secondary" icon={Share2} onPress={() => void Share.share({ message: result })} />
          <Button title="Scan another" variant="secondary" icon={Camera} onPress={() => setResult(null)} />
        </Card>
      ) : (
        <T muted center>Point the camera at a QR code.</T>
      )}
    </View>
  );
}
