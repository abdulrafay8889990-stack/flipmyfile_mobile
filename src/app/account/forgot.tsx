import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { KeyRound, Link2, Mail } from 'lucide-react-native';
import { account, tokenFrom } from '@/account/api';
import { AuthFrame, errorText, Small } from '@/account/AuthForm';
import { Button, Field, Input, Notice } from '@/ui';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');

  const send = async () => {
    setError('');
    setBusy(true);
    try {
      const r = await account.forgot(email.trim());
      if (!r.emailConfigured) setError('Email isn’t set up on the server yet. Please contact support.');
      else setSent(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const token = tokenFrom(link);

  return (
    <>
      <Stack.Screen options={{ headerTransparent: true, headerTitle: '', headerTintColor: '#FFFFFF', headerStyle: { backgroundColor: 'transparent' } }} />
      <AuthFrame title="Reset your password" subtitle="We’ll email you a link that’s valid for 60 minutes">
        {!sent ? (
          <>
            <Field label="Email">
              <Input value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" />
            </Field>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button title="Email me a reset link" icon={Mail} busy={busy} disabled={!email.includes('@')} onPress={() => void send()} />
          </>
        ) : (
          <>
            <Notice tone="success">If an account uses {email.trim()}, a reset link is on its way. Open it on this phone and FlipMyFile opens to set a new password.</Notice>
            <Field label="Link didn’t open the app?" help="Copy the link from the email and paste it here.">
              <Input value={link} onChangeText={setLink} placeholder="https://flipmyfile.space/account/reset?token=…" />
            </Field>
            <Button title="Continue" icon={KeyRound} disabled={!token} onPress={() => router.replace({ pathname: '/account/reset', params: { token: token! } })} />
            <Button title="Send it again" icon={Link2} variant="secondary" busy={busy} onPress={() => void send()} />
          </>
        )}
        <Small>Agents: this also sets the password for an invite from your team owner.</Small>
      </AuthFrame>
    </>
  );
}
