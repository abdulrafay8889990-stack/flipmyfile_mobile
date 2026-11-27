import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NIGHT, FONT } from '@/theme';
import { AnimatedLogo, Wordmark } from './Logo';

/** Same size as the native splash image (app.config.ts → expo-splash-screen imageWidth). */
export const SPLASH_LOGO = 96;
const MIN_MS = 2000;
const soft = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Takes over from the native splash (static mark on the night background) at the same spot:
 * the mark comes alive (arrow redraws, page flips, glow breathes), the wordmark rises, and once the
 * app is ready the whole screen fades away. Same sequence as the website's boot loader.
 *
 * Shown in a Modal so it draws above the navigator's native screens. The wordmark and the fade use
 * React Native's own Animated (native driver), which runs reliably inside an Android Modal.
 */
export function Splash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const [started] = useState(() => Date.now());
  const [fade] = useState(() => new Animated.Value(1));
  const [word] = useState(() => new Animated.Value(0));

  useEffect(() => {
    // Start at once (waiting for the reduce-motion answer made it late on slow phones); with
    // reduce motion on, jump to the end.
    const rise = Animated.timing(word, { toValue: 1, duration: 450, delay: 120, easing: soft, useNativeDriver: true });
    rise.start();
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) {
        rise.stop();
        word.setValue(1);
      }
    });
    return () => rise.stop();
  }, [word]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(
      () => Animated.timing(fade, { toValue: 0, duration: 450, easing: soft, useNativeDriver: true }).start(({ finished }) => finished && onDone()),
      Math.max(0, MIN_MS - (Date.now() - started)),
    );
    return () => clearTimeout(t);
  }, [ready, started, onDone, fade]);

  const scale = fade.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] });
  const rise = word.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: NIGHT, opacity: fade, transform: [{ scale }] }]} pointerEvents={ready ? 'none' : 'auto'}>
        <LinearGradient colors={['rgba(239,62,54,0.32)', 'rgba(239,62,54,0)']} start={{ x: 0.1, y: 0 }} end={{ x: 0.6, y: 0.5 }} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={['rgba(249,115,22,0)', 'rgba(249,115,22,0.24)']} start={{ x: 0.4, y: 0.5 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <AnimatedLogo size={SPLASH_LOGO} loop intro={false} />
        </View>
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingTop: SPLASH_LOGO + 84 }]} pointerEvents="none">
          <Animated.View style={{ alignItems: 'center', opacity: word, transform: [{ translateY: rise }] }}>
            <Wordmark size={30} color="#FFFFFF" />
            <Animated.Text style={{ marginTop: 8, fontFamily: FONT['600'], fontSize: 12, letterSpacing: 3, color: 'rgba(255,255,255,0.5)' }}>FILE TOOLS FOR EVERY DEVICE</Animated.Text>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
}
