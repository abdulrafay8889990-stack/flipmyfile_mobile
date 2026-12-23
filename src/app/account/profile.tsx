import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { KeyRound, Save, Trash2 } from 'lucide-react-native';
import { useLicence } from '@/licence/LicenceContext';
import { PASSWORD_HINT, strongPassword } from '@/account/password';
import { account } from '@/account/api';
import { errorText } from '@/account/AuthForm';
import { useMe } from '@/account/useAccount';
import { Avatar } from '@/account/parts';
import { Button, Card, Field, Input, Notice, PasswordInput, Reveal, T } from '@/ui';
import { space, useColors } from '@/theme';

export default function ProfileScreen() {
  const c = useColors();
  const { startSession, signOut } = useLicence();
  const { me, token } = useMe();
  const [name, setName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState<'profile' | 'password' | 'delete' | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const shownName = name ?? me?.customer.name ?? '';
  const shownEmail = email ?? me?.customer.email ?? '';

  const save = async (kind: 'profile' | 'password') => {
    if (!token) return;
    setBusy(kind);
    setMessage(null);
    try {
      const r = await account.update(
        token,
        kind === 'profile' ? { name: shownName.trim(), email: shownEmail.trim() } : { currentPassword: current, newPassword: next },
      );
      // A password change ends every session; the server hands this phone a fresh one.
      await startSession(r.token ?? token, r.customer);
      setCurrent('');
      setNext('');
      setMessage({ tone: 'success', text: kind === 'profile' ? 'Saved.' : 'Password changed. Other devices are signed out.' });
    } catch (err) {
      setMessage({ tone: 'danger', text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const remove = () =>
    Alert.alert('Delete your account?', 'Your plan stops renewing, every device key stops working and you are signed out. Receipts are kept for accounting. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete account',
        style: 'destructive',
        onPress: async () => {
          if (!token) return;
          setBusy('delete');
          try {
            await account.remove(token, deletePassword);
            await signOut();
            router.dismissTo('/account');
            Alert.alert('Account deleted', 'Your FlipMyFile account has been deleted.');
          } catch (err) {
            setMessage({ tone: 'danger', text: errorText(err) });
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: 'Profile' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
        <Reveal>
          <View style={{ alignItems: 'center', gap: space.sm }}>
            <Avatar name={shownName || shownEmail} size={72} />
            <T size={20} weight="800">{shownName}</T>
          </View>
        </Reveal>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        <Reveal index={1}>
          <Card>
            <Field label="Name">
              <Input value={shownName} onChangeText={setName} autoCapitalize="words" />
            </Field>
            <Field label="Email" help="Changing it means agents’ invites must be accepted again for the new address.">
              <Input value={shownEmail} onChangeText={setEmail} keyboardType="email-address" />
            </Field>
            <Button title="Save" icon={Save} busy={busy === 'profile'} disabled={!me} onPress={() => void save('profile')} />
          </Card>
        </Reveal>
        <Reveal index={2}>
          <Card>
            <T size={17} weight="800">Change password</T>
            <Field label="Current password">
              <PasswordInput value={current} onChangeText={setCurrent} autoComplete="password" />
            </Field>
            <Field label="New password" help={`${PASSWORD_HINT} Other devices are signed out.`}>
              <PasswordInput value={next} onChangeText={setNext} autoComplete="new-password" />
            </Field>
            <Button title="Change password" icon={KeyRound} variant="secondary" busy={busy === 'password'} disabled={!current || !strongPassword(next)} onPress={() => void save('password')} />
          </Card>
        </Reveal>
        <Reveal index={3}>
          <Card>
            <T size={17} weight="800" color={c.danger}>Delete account</T>
            <T muted size={13.5}>Stops renewal, turns off every device key and removes your personal details. Enter your password to confirm.</T>
            <PasswordInput value={deletePassword} onChangeText={setDeletePassword} placeholder="Password" />
            <Button title="Delete my account" icon={Trash2} variant="danger" busy={busy === 'delete'} disabled={!deletePassword} onPress={remove} />
          </Card>
        </Reveal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
