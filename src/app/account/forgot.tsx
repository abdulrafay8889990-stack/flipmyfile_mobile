import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { router, Stack } from 'expo-router';
import { KeyRound, Mail } from 'lucide-react-native';
import { useLicence } from '@/licence/LicenceContext';
import { PASSWORD_HINT, strongPassword } from '@/account/password';
import { account, tokenFrom } from '@/account/api';
import { AuthFrame, errorText, Small } from '@/account/AuthForm';
import { Button, Field, Input, Notice, PasswordInput, T } from '@/ui';
import { useColors } from '@/theme';

/**
 * Forgot password: we email a 6-digit code (and a link). Enter the code and a new password
 * here and you're signed in. Pasting the link still works for older emails.
 */
export default function Forgot() {
  const c = useColors();
  const { startSession } = useLicence();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [minutes, setMinutes] = useState(10);
  const [wait, setWait] = useState(0);
  const [showLink, setShowLink] = useState(false);
  const [link, setLink] = useState('');

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    setError('');
    setBusy(true);
    try {
      const r = await account.forgot(email.trim());
      if (!r.emailConfigured) setError('Email isn’t set up on the server yet. Please contact support.');
      else {
        setSent(true);
        setMinutes(r.codeMinutes ?? 10);
        setWait(r.resendSeconds ?? 60);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setError('');
    if (password !== again) return setError('The two passwords are different.');
    setBusy(true);
    try {
      const session = await account.resetWithCode(email.trim(), code, password);
      await startSession(session.token, session.customer);
      router.dismissTo('/account');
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
      <AuthFrame title={sent ? 'Check your email' : 'Reset your password'} subtitle={sent ? `Enter the 6-digit code we sent to ${email.trim()}` : 'We’ll email you a 6-digit code'}>
        {!sent ? (
          <>
            <Field label="Email">
              <Input value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" />
            </Field>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button title="Email me a code" icon={Mail} busy={busy} disabled={!email.includes('@')} onPress={() => void send()} />
          </>
        ) : (
          <>
            <Notice tone="info" icon={Mail}>{`If an account uses ${email.trim()}, the code is on its way. It works for ${minutes} minutes; check the spam folder too.`}</Notice>
            <Field label="6-digit code">
              <Input
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                autoFocus
                accessibilityLabel="6-digit code"
                style={{ textAlign: 'center', fontSize: 28, letterSpacing: 10, fontWeight: '700' }}
              />
            </Field>
            <Field label="New password" help={PASSWORD_HINT}>
              <PasswordInput value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" placeholder="New password" />
            </Field>
            <Field label="Repeat it">
              <PasswordInput value={again} onChangeText={setAgain} autoComplete="new-password" placeholder="New password again" onSubmitEditing={() => void save()} />
            </Field>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button title="Save and sign in" icon={KeyRound} busy={busy} disabled={code.length !== 6 || !strongPassword(password) || !again} onPress={() => void save()} />
            <Pressable onPress={() => void send()} disabled={wait > 0 || busy} hitSlop={8} accessibilityRole="button">
              <T center weight="700" color={wait > 0 || busy ? c.textMuted : c.brandDeep}>
                {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
              </T>
            </Pressable>
            <Pressable onPress={() => setShowLink((v) => !v)} hitSlop={8} accessibilityRole="button">
              <T center size={14} muted>{showLink ? 'Hide' : 'Have the link from the email instead?'}</T>
            </Pressable>
            {showLink ? (
              <>
                <Field label="Link from the email" help="Copy the link from the email and paste it here.">
                  <Input value={link} onChangeText={setLink} placeholder="https://flipmyfile.space/account/reset?token=…" />
                </Field>
                <Button title="Continue with the link" icon={KeyRound} variant="secondary" disabled={!token} onPress={() => router.replace({ pathname: '/account/reset', params: { token: token! } })} />
              </>
            ) : null}
          </>
        )}
        <Small>Agents: this also sets the password for an invite from your team owner.</Small>
      </AuthFrame>
    </>
  );
}
