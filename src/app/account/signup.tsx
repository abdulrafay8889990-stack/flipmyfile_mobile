import { useState } from 'react';
import { Linking, Pressable } from 'react-native';
import { router, Stack } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { useLicence } from '@/licence/LicenceContext';
import { PASSWORD_HINT, strongPassword } from '@/account/password';
import { account } from '@/account/api';
import { AuthFrame, errorText, LinkRow, Small } from '@/account/AuthForm';
import { SITE_URL } from '@/config';
import { Button, Field, Input, Notice, PasswordInput, T } from '@/ui';
import { useColors } from '@/theme';

export default function SignUp() {
  const c = useColors();
  const { startSession } = useLicence();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      const session = await account.signup(name.trim(), email.trim(), password);
      await startSession(session.token, session.customer);
      // New accounts confirm their email with the code we just sent (when the server sends codes).
      if (session.verification?.required) router.replace(`/account/verify?sent=${session.verification.codeSent ? 1 : 0}`);
      else router.dismissTo('/account');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerTransparent: true, headerTitle: '', headerTintColor: '#FFFFFF', headerStyle: { backgroundColor: 'transparent' } }} />
      <AuthFrame title="Create your account" subtitle="One account for the app, the desktop app and the website">
        <Field label="Your name">
          <Input value={name} onChangeText={setName} placeholder="Full name" autoCapitalize="words" autoComplete="name" textContentType="name" />
        </Field>
        <Field label="Email">
          <Input value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        </Field>
        <Field label="Password" help={PASSWORD_HINT}>
          <PasswordInput value={password} onChangeText={setPassword} placeholder="Choose a password" autoComplete="new-password" textContentType="newPassword" />
        </Field>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button title="Create account" icon={UserPlus} busy={busy} disabled={name.trim().length < 2 || !email || !strongPassword(password)} onPress={() => void submit()} />
        <Small>By creating an account you agree to the</Small>
        <LinkRow>
          <Pressable onPress={() => void Linking.openURL(`${SITE_URL}/terms`)} hitSlop={6}>
            <T size={13} weight="700" color={c.brandDeep}>Terms</T>
          </Pressable>
          <Small>and</Small>
          <Pressable onPress={() => void Linking.openURL(`${SITE_URL}/privacy`)} hitSlop={6}>
            <T size={13} weight="700" color={c.brandDeep}>Privacy Policy</T>
          </Pressable>
        </LinkRow>
        <LinkRow>
          <Small>Already have an account?</Small>
          <Pressable onPress={() => router.replace('/account/signin')} hitSlop={8}>
            <T size={13} weight="700" color={c.brandDeep}>Sign in</T>
          </Pressable>
        </LinkRow>
      </AuthFrame>
    </>
  );
}
