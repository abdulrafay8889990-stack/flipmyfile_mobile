import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';
import { AnimatedLogo } from '@/brand/Logo';
import { NightBackdrop } from '@/brand/Night';
import { FieldError } from './api';
import { T } from '@/ui';
import { FONT, radius, space, useColors } from '@/theme';

/** The shared frame of the sign-in, sign-up and password screens: night hero with the logo, then a card. */
export function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 48 }}>
        <NightBackdrop style={{ paddingTop: insets.top + 56, paddingBottom: 56, alignItems: 'center', borderBottomLeftRadius: 32, borderBottomRightRadius: 32 }}>
          <AnimatedLogo size={64} />
          <Animated.View entering={FadeInDown.delay(250).duration(450).easing(Easing.bezier(0.22, 1, 0.36, 1))} style={{ alignItems: 'center', marginTop: space.lg, paddingHorizontal: space.xl }}>
            <Text style={{ fontFamily: FONT['800'], fontSize: 26, color: '#FFFFFF', letterSpacing: -0.5, textAlign: 'center' }}>{title}</Text>
            <Text style={{ marginTop: 6, fontFamily: FONT['500'], fontSize: 14, color: 'rgba(255,255,255,0.65)', textAlign: 'center' }}>{subtitle}</Text>
          </Animated.View>
        </NightBackdrop>
        <Animated.View entering={FadeInDown.delay(120).duration(450)} style={{ marginTop: -28, marginHorizontal: space.lg, width: '92%', maxWidth: 480, alignSelf: 'center', backgroundColor: c.card, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.md }}>
          {children}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The message for a form error, with the first per-field message when there is one. */
export function errorText(err: unknown): string {
  if (err instanceof FieldError) return Object.values(err.fields)[0] ?? err.message;
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

export function LinkRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: space.xs }}>{children}</View>;
}

export function Small({ children }: { children: ReactNode }) {
  return <T size={13} muted center>{children}</T>;
}
