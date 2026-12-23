import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { KeyRound } from 'lucide-react-native';
import { useLicence } from '@/licence/LicenceContext';
import { PASSWORD_HINT, strongPassword } from '@/account/password';
import { account } from '@/account/api';
import { AuthFrame, errorText, Small } from '@/account/AuthForm';
import { Button, Field, Notice, PasswordInput } from '@/ui';

/**
 * Set a new password. Opened by the emailed link (https://flipmyfile.space/account/reset?token=…,
 * an Android App Link, so the same path as on the website) or from "paste the link" on Forgot.
 * Agents land here from their invite (welcome=1) to choose their first password.
 */
export default function Reset() {
  const { token, welcome } = useLocalSearchParams<{ token?: string; welcome?: string }>();
  const { startSession } = useLicence();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (password !== again) return setError('The two passwords are different.');
    setBusy(true);
    try {
      const session = await account.reset(String(token ?? ''), password);
      await startSession(session.token, session.customer);
      router.dismissTo('/account');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerTransparent: true, headerTitle: '', headerTintColor: '#FFFFFF', headerStyle: { backgroundColor: 'transparent' } }} />
      <AuthFrame title={welcome ? 'Welcome to the team' : 'Choose a new password'} subtitle={welcome ? 'Set your password to start using FlipMyFile' : 'Then you’re signed in on this phone'}>
        {!token ? <Notice tone="danger">This link is incomplete. Open the newest email from FlipMyFile, or request a new link.</Notice> : null}
        <Field label="New password" help={PASSWORD_HINT}>
          <PasswordInput value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" placeholder="New password" />
        </Field>
        <Field label="Repeat it">
          <PasswordInput value={again} onChangeText={setAgain} autoComplete="new-password" placeholder="New password again" onSubmitEditing={() => void submit()} />
        </Field>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button title={welcome ? 'Set password' : 'Save new password'} icon={KeyRound} busy={busy} disabled={!token || !strongPassword(password) || !again} onPress={() => void submit()} />
        <Small>Reset links work once and expire after 60 minutes.</Small>
      </AuthFrame>
    </>
  );
}
