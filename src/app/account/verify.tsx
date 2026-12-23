import { useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { MailCheck } from 'lucide-react-native';
import { useLicence } from '@/licence/LicenceContext';
import { account } from '@/account/api';
import { AuthFrame, errorText, Small } from '@/account/AuthForm';
import { Button, Field, Input, Notice, T } from '@/ui';
import { useColors } from '@/theme';

const RESEND_SECONDS = 60;

/** Enter the 6-digit code from the verification email (after sign-up, or from the Account tab). */
export default function VerifyEmail() {
  const c = useColors();
  const { token, customer } = useLicence();
  const params = useLocalSearchParams<{ sent?: string }>();
  const firstSent = params.sent === '1';
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(
    firstSent
      ? `We sent a 6-digit code to ${customer?.email ?? 'your email'}.`
      : params.sent === '0'
        ? ''
        : `Enter the code from the verification email we sent to ${customer?.email ?? 'your email'}, or ask for a new one.`,
  );
  const [wait, setWait] = useState(firstSent ? RESEND_SECONDS : 0);
  const tried = useRef('');
  const autoSent = useRef(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    if (!token) return;
    setSending(true);
    setError('');
    try {
      const r = await account.sendCode(token);
      setInfo(`We sent a new code to ${r.sentTo}. It works for ${r.codeMinutes} minutes.`);
      setWait(r.resendSeconds);
      setCode('');
      tried.current = '';
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSending(false);
    }
  };

  // Opened with no code on its way: send one straight away, once.
  useEffect(() => {
    if (params.sent === '0' && !autoSent.current) {
      autoSent.current = true;
      void resend();
    }
    // Once, on opening: later sends come from the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (value: string) => {
    if (!token || busy || value.length !== 6 || tried.current === value) return;
    tried.current = value;
    setBusy(true);
    setError('');
    try {
      await account.verifyEmail(token, value);
      router.dismissTo('/account');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  const typed = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void verify(digits);
  };

  return (
    <>
      <Stack.Screen options={{ headerTransparent: true, headerTitle: '', headerTintColor: '#FFFFFF', headerStyle: { backgroundColor: 'transparent' } }} />
      <AuthFrame title="Verify your email" subtitle="Enter the 6-digit code we emailed you">
        {info ? (
          <Notice tone="info" icon={MailCheck}>
            {`${info} Check the spam folder if it isn’t in your inbox in a minute.`}
          </Notice>
        ) : null}
        <Field label="Verification code">
          <Input
            value={code}
            onChangeText={typed}
            placeholder="••••••"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={7}
            autoFocus
            accessibilityLabel="Verification code"
            style={{ textAlign: 'center', fontSize: 28, letterSpacing: 10, fontWeight: '700' }}
          />
        </Field>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button title="Verify email" icon={MailCheck} busy={busy} disabled={code.length !== 6} onPress={() => {
          tried.current = '';
          void verify(code);
        }} />
        <Pressable onPress={() => void resend()} disabled={wait > 0 || sending} hitSlop={8} accessibilityRole="button">
          <T center weight="700" color={wait > 0 || sending ? c.textMuted : c.brandDeep}>
            {sending ? 'Sending…' : wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          </T>
        </Pressable>
        <Small>You need a verified email to buy a plan and to add agents.</Small>
      </AuthFrame>
    </>
  );
}
