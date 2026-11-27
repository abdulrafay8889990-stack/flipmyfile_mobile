import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { LicenceProvider, useLicence } from '@/licence/LicenceContext';
import { Splash } from '@/brand/Splash';
import { FONT, useColors, useIsDark } from '@/theme';

void SplashScreen.preventAutoHideAsync();

// Plus Jakarta Sans, bundled with the app (works offline), registered under the names in FONT.
const FONTS = {
  [FONT['400']]: require('@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf'),
  [FONT['500']]: require('@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf'),
  [FONT['600']]: require('@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf'),
  [FONT['700']]: require('@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf'),
  [FONT['800']]: require('@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf'),
};

function Navigator() {
  const c = useColors();
  const dark = useIsDark();
  const { ready } = useLicence();
  const [splashGone, setSplashGone] = useState(false);
  const done = useCallback(() => setSplashGone(true), []);

  // The animated splash is drawn over the app at the native splash's exact spot, so hide the
  // native one as soon as it is on screen.
  useEffect(() => {
    const t = setTimeout(() => void SplashScreen.hideAsync(), 60);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <StatusBar style={splashGone ? (dark ? 'light' : 'dark') : 'light'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.background },
          headerTintColor: c.text,
          headerTitleStyle: { fontFamily: FONT['800'], fontSize: 18 },
          contentStyle: { backgroundColor: c.background },
          headerShadowVisible: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="tool/[id]" options={{ title: '' }} />
      </Stack>
      {!splashGone && <Splash ready={ready} onDone={done} />}
    </View>
  );
}

export default function RootLayout() {
  const dark = useIsDark();
  const [fontsLoaded, fontError] = useFonts(FONTS);
  // Until the fonts are in, the native splash stays up.
  if (!fontsLoaded && !fontError) return null;
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: '#EF3E36', background: dark ? '#120D10' : '#FFFDFC' } }}>
      <LicenceProvider>
        <Navigator />
      </LicenceProvider>
    </ThemeProvider>
  );
}
