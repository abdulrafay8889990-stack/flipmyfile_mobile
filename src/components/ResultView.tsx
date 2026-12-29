import { useState } from 'react';
import { Alert, Share, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { Download, FileText, Share2 } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { SavedFile } from '@/files';
import { zipResults } from '@/engines/run';
import type { ResultDetail } from '@/engines/pdf';
import { Button, Card, DoneCheck, formatBytes, T } from '@/ui';
import { space, useColors } from '@/theme';

const isImage = (f: SavedFile) => f.mime.startsWith('image/');

export async function shareFile(file: SavedFile) {
  if (!(await Sharing.isAvailableAsync())) return Alert.alert('Sharing isn’t available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType: file.mime, dialogTitle: file.name });
}

export async function saveToPhotos(files: SavedFile[]) {
  const { granted } = await requestPermissionsAsync(true);
  if (!granted) return Alert.alert('Allow FlipMyFile to add photos in Settings to save images.');
  for (const f of files) await Asset.create(f.uri);
  Alert.alert(files.length === 1 ? 'Saved to Photos' : `${files.length} images saved to Photos`);
}

export function ResultView({ files, text, note, details, zipName }: { files: SavedFile[]; text?: string; note?: string; details?: ResultDetail[]; zipName: string }) {
  const c = useColors();
  const [zipping, setZipping] = useState(false);
  const images = files.filter(isImage);

  return (
    <Animated.View entering={FadeInDown.duration(380)}>
    <Card style={{ borderColor: c.success + '55' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <DoneCheck size={34} />
        <View style={{ flex: 1 }}>
          <T size={19} weight="800">Done</T>
          {note ? <T size={13.5} muted>{note}</T> : null}
        </View>
      </View>
      {details?.length ? (
        <View accessibilityLabel="Settings applied to the PDF" style={{ backgroundColor: c.cardMuted, borderRadius: 12, paddingHorizontal: space.md, paddingVertical: space.sm }}>
          <T size={12} weight="700" muted style={{ marginBottom: 2 }}>APPLIED TO YOUR PDF</T>
          {details.map((d) => (
            <View key={d.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: 4 }}>
              <T size={13.5} muted>{d.label}</T>
              <T size={13.5} weight="600" style={{ flexShrink: 1, textAlign: 'right' }}>{d.value}</T>
            </View>
          ))}
        </View>
      ) : null}
      {text ? (
        <View style={{ gap: space.sm }}>
          <T selectable size={14} style={{ backgroundColor: c.cardMuted, padding: space.md, borderRadius: 12 }}>
            {text}
          </T>
          <Button title="Share text" icon={Share2} variant="secondary" onPress={() => void Share.share({ message: text })} />
        </View>
      ) : null}
      {files.map((f) => (
        <View key={f.uri} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs }}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
            <FileText color={c.brandDeep} size={19} />
          </View>
          <View style={{ flex: 1 }}>
            <T weight="600" size={14} lines={1}>{f.name}</T>
            <T muted size={12}>{formatBytes(f.size)}</T>
          </View>
          <Button title="Share" variant="secondary" icon={Share2} small onPress={() => void shareFile(f)} />
        </View>
      ))}
      {files.length > 1 && (
        <Button
          title="Share all as ZIP"
          icon={Share2}
          busy={zipping}
          onPress={async () => {
            setZipping(true);
            try {
              await shareFile(await zipResults(files, zipName));
            } finally {
              setZipping(false);
            }
          }}
        />
      )}
      {images.length > 0 && <Button title={images.length > 1 ? 'Save all to Photos' : 'Save to Photos'} variant="secondary" icon={Download} onPress={() => void saveToPhotos(images)} />}
      <T muted size={12.5}>Results stay on this phone (History tab) until you delete them. To keep a PDF in Files, choose “Share”, then “Save to Files”.</T>
    </Card>
    </Animated.View>
  );
}
