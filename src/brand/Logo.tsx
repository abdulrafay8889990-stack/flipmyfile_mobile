import { useEffect } from 'react';
import { Text, View, type TextStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop, Circle } from 'react-native-svg';
import { FONT } from '@/theme';

/**
 * The FlipMyFile mark (same as the website's LogoMark and brand/logo-mark.svg): a red→orange
 * rounded square, a translucent back page, a white front page with a folded corner and an arrow.
 */
const FRONT = 'M16 13h10l5 5v11a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2V15a2 2 0 0 1 2-2z';
const FOLD = 'M26 13v4a1 1 0 0 0 1 1h4';
const ARROW = 'M18 24h8m0 0-2.5-2.5M26 24l-2.5 2.5';

function Square({ id }: { id: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 40 40">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#EF3E36" />
          <Stop offset="1" stopColor="#F97316" />
        </LinearGradient>
      </Defs>
      <Rect width="40" height="40" rx="12" fill={`url(#${id})`} />
    </Svg>
  );
}

/** The static mark. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Defs>
          <LinearGradient id="fmf-mark" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#EF3E36" />
            <Stop offset="1" stopColor="#F97316" />
          </LinearGradient>
        </Defs>
        <Rect width="40" height="40" rx="12" fill="url(#fmf-mark)" />
        <Rect x="9" y="8" width="15" height="20" rx="2.5" fill="#FFFFFF" opacity={0.45} />
        <Path d={FRONT} fill="#FFFFFF" />
        <Path d={FOLD} fill="#FFD6CF" />
        <Path d={ARROW} fill="none" stroke="#D92D20" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const bounce = Easing.bezier(0.34, 1.56, 0.64, 1);
const soft = Easing.bezier(0.22, 1, 0.36, 1);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);
const fill = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } as const;

/**
 * The loader: square pops in, back page rises, front page flips in, fold drops, arrow draws,
 * a glow breathes behind. With `loop` the arrow redraws and the page flips while loading.
 * Same sequence as the website's boot loader (index.html) and the desktop splash.
 */
export function AnimatedLogo({ size = 72, loop = false, glow = true, intro = true }: { size?: number; loop?: boolean; glow?: boolean; intro?: boolean }) {
  const reduce = useReducedMotion();
  // Without the intro (taking over from the native splash, which already shows the mark) everything starts in place.
  const shown = reduce || !intro;
  const sq = useSharedValue(shown ? 1 : 0);
  const back = useSharedValue(shown ? 1 : 0);
  const front = useSharedValue(shown ? 1 : 0);
  const fold = useSharedValue(shown ? 1 : 0);
  const arrow = useSharedValue(shown ? 0 : 16);
  const breathe = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    const d = intro ? 1 : 0;
    sq.value = withTiming(1, { duration: 420 * d, easing: bounce });
    back.value = withDelay(180 * d, withTiming(1, { duration: 340 * d, easing: soft }));
    fold.value = withDelay(620 * d, withTiming(1, { duration: 240 * d, easing: soft }));
    if (loop) {
      front.value = withSequence(
        withDelay(300 * d, withTiming(1, { duration: 400 * d, easing: bounce })),
        withRepeat(withSequence(withDelay(2560, withTiming(0, { duration: 320, easing: inOut })), withTiming(1, { duration: 320, easing: inOut })), -1),
      );
      arrow.value = withSequence(
        withDelay(700 * d, withTiming(0, { duration: 340 * d, easing: soft })),
        withRepeat(
          withSequence(withDelay(880, withTiming(-16, { duration: 320, easing: inOut })), withTiming(16, { duration: 0 }), withTiming(0, { duration: 400, easing: soft })),
          -1,
        ),
      );
    } else {
      front.value = withDelay(300, withTiming(1, { duration: 400, easing: bounce }));
      arrow.value = withDelay(700, withTiming(0, { duration: 340, easing: soft }));
    }
    breathe.value = withRepeat(withTiming(1, { duration: 1200, easing: inOut }), -1, true);
  }, [reduce, loop, intro, sq, back, front, fold, arrow, breathe]);

  const sqStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, sq.value * 1.6), transform: [{ scale: 0.4 + 0.6 * sq.value }] }));
  const backStyle = useAnimatedStyle(() => ({ opacity: back.value, transform: [{ translateY: (1 - back.value) * size * 0.12 }] }));
  const frontStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.001, front.value) }] }));
  const foldStyle = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0.001, fold.value) }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: (0.45 + 0.35 * breathe.value) * sq.value, transform: [{ scale: 0.9 + 0.18 * breathe.value }] }));
  const arrowProps = useAnimatedProps(() => ({ strokeDashoffset: arrow.value }));

  const g = size * 2.2;
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel="FlipMyFile">
      {glow && (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: g, height: g, left: (size - g) / 2, top: (size - g) / 2 + size * 0.12 }, glowStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100">
            <Defs>
              <RadialGradient id="fmf-glow" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#EF3E36" stopOpacity={0.55} />
                <Stop offset="0.45" stopColor="#F97316" stopOpacity={0.22} />
                <Stop offset="1" stopColor="#F97316" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx="50" cy="50" r="50" fill="url(#fmf-glow)" />
          </Svg>
        </Animated.View>
      )}
      <Animated.View style={[fill, sqStyle]}>
        <Square id="fmf-anim-sq" />
      </Animated.View>
      <Animated.View style={[fill, backStyle]}>
        <Svg width="100%" height="100%" viewBox="0 0 40 40">
          <Rect x="9" y="8" width="15" height="20" rx="2.5" fill="#FFFFFF" opacity={0.45} />
        </Svg>
      </Animated.View>
      <Animated.View style={[fill, { transformOrigin: '56.25% 55%' }, frontStyle]}>
        <Svg style={fill} width="100%" height="100%" viewBox="0 0 40 40">
          <Path d={FRONT} fill="#FFFFFF" />
        </Svg>
        <Animated.View style={[fill, { transformOrigin: '77.5% 32.5%' }, foldStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 40 40">
            <Path d={FOLD} fill="#FFD6CF" />
          </Svg>
        </Animated.View>
        <Svg style={fill} width="100%" height="100%" viewBox="0 0 40 40">
          <AnimatedPath d={ARROW} fill="none" stroke="#D92D20" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="16" animatedProps={arrowProps} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** "flip my file" with "my" in brand red. */
export function Wordmark({ size = 20, color = '#171717', style }: { size?: number; color?: string; style?: TextStyle }) {
  return (
    <Text style={[{ fontFamily: FONT['800'], fontSize: size, color, letterSpacing: -0.4 }, style]}>
      flip<Text style={{ color: '#EF3E36' }}>my</Text>file
    </Text>
  );
}
