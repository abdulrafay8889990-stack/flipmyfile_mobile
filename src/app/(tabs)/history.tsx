import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Share2, Trash2 } from 'lucide-react-native';
import { clearHistory, loadHistory, removeHistory, type HistoryEntry } from '@/files';
import { shareFile } from '@/components/ResultView';
import { Button, Card, formatBytes, Screen, T } from '@/ui';
import { space } from '@/theme';

export default function HistoryScreen() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const reload = useCallback(() => {
    void loadHistory().then(setEntries);
  }, []);
  useFocusEffect(reload);

  return (
    <Screen>
      {entries.length === 0 ? (
        <Card>
          <T weight="700" size={17}>Nothing here yet</T>
          <T muted>Results from the tools are kept on this phone so you can share them again. Delete them whenever you like.</T>
        </Card>
      ) : (
        entries.map((e) => (
          <Card key={e.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <T weight="700">{e.toolName}</T>
                <T muted size={12.5}>
                  {new Date(e.createdAt).toLocaleString()}
                  {e.note ? ` · ${e.note}` : ''}
                </T>
              </View>
              <Button
                title=""
                icon={Trash2}
                variant="danger"
                onPress={() => void removeHistory(e.id).then(reload)}
              />
            </View>
            {e.text ? <T size={13} muted>{e.text.slice(0, 160)}{e.text.length > 160 ? '…' : ''}</T> : null}
            {e.files.map((f) => (
              <View key={f.uri} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="600">{f.name}</T>
                  <T size={12} muted>{formatBytes(f.size)}</T>
                </View>
                <Button title="Share" icon={Share2} variant="secondary" onPress={() => void shareFile(f)} />
              </View>
            ))}
          </Card>
        ))
      )}
      {entries.length > 0 && (
        <Button
          title="Delete all"
          variant="danger"
          icon={Trash2}
          onPress={() =>
            Alert.alert('Delete all results?', 'This removes every result from this phone.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => void clearHistory().then(reload) },
            ])
          }
        />
      )}
    </Screen>
  );
}
