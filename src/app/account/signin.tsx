import { useState } from 'react';
import { Pressable } from 'react-native';
import { router, Stack } from 'expo-router';
import { LogIn } from 'lucide-react-native';
import { useLicence } from '@/licence/LicenceContext';
import { AuthFrame, errorText, LinkRow, Small } from '@/account/AuthForm';
import { Button, Field, Input, Notice, PasswordInput, T } from '@/ui';
import { useColors } from '@/theme';

export default function SignIn() {
  const c = useColors();
  const { signIn, busy } = useLicence();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    try {
      await signIn(email.trim(), password);
      router.dismissTo('/account');
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerTransparent: true, headerTitle: '', headerTintColor: '#FFFFFF', headerStyle: { backgroundColor: 'transparent' } }} />
      <AuthFrame title="Welcome back" subtitle="Sign in to your FlipMyFile account">
        <Field label="Email">
          <Input value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        </Field>
        <Field label="Password">
          <PasswordInput value={password} onChangeText={setPassword} placeholder="Your password" autoComplete="password" textContentType="password" onSubmitEditing={() => void submit()} />
        </Field>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button title="Sign in" icon={LogIn} busy={busy} disabled={!email || !password} onPress={() => void submit()} />
        <Pressable onPress={() => router.push('/account/forgot')} hitSlop={8}>
          <T center weight="700" color={c.brandDeep}>Forgot your password?</T>
        </Pressable>
        <LinkRow>
          <Small>New to FlipMyFile?</Small>
          <Pressable onPress={() => router.replace('/account/signup')} hitSlop={8}>
            <T size={13} weight="700" color={c.brandDeep}>Create an account</T>
          </Pressable>
        </LinkRow>
        <Small>Agents: use the email your team owner added and the password you set from the invite email.</Small>
      </AuthFrame>
    </>
  );
}
