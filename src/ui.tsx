import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { AlertTriangle, Clock3, Eye, EyeOff, Lock, ShieldCheck, Wifi, type LucideIcon } from 'lucide-react-native';
import { CAN_LINK_TO_PRICING } from './config';
import { useLicence } from './licence/LicenceContext';
import type { LockReason, Status } from './licence/state';
import { cardShadow, FONT, GRADIENT, GRADIENT_LOCATIONS, radius, space, useColors, useLayout, type Weight } from './theme';
import { visible, type ToolField } from './tools/catalog';

export const tap = () => void Haptics.selectionAsync().catch(() => {});

export function Screen({ children, scroll = true, header }: { children: ReactNode; scroll?: boolean; header?: ReactNode }) {
  const c = useColors();
  const { gutter } = useLayout();
  // On tablets the content stays a readable width, centred.
  const body = <View style={{ padding: gutter, gap: space.lg, paddingBottom: space.xxl * 3, width: '100%', maxWidth: 760, alignSelf: 'center' }}>{children}</View>;
  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: c.background }}>
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {header}
          {body}
        </ScrollView>
      ) : (
        <>
          {header}
          {body}
        </>
      )}
    </SafeAreaView>
  );
}

/** Fade-and-rise entry, staggered by `index` (the website's reveal-on-scroll). */
export function Reveal({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.delay(Math.min(index, 12) * 45).duration(420).easing(Easing.bezier(0.22, 1, 0.36, 1))} style={style}>
      {children}
    </Animated.View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.card, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.md }, cardShadow(c), style]}>{children}</View>;
}

export function T({
  children,
  size = 15,
  weight = '400',
  muted,
  color,
  center,
  style,
  selectable,
  lines,
  ellipsize,
}: {
  children: ReactNode;
  size?: number;
  weight?: Weight;
  muted?: boolean;
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  selectable?: boolean;
  lines?: number;
  /** Where a cut-off line shows "…" (middle keeps both ends of an email address). */
  ellipsize?: 'head' | 'middle' | 'tail';
}) {
  const c = useColors();
  return (
    <Text
      selectable={selectable}
      numberOfLines={lines}
      ellipsizeMode={ellipsize}
      style={[{ fontFamily: FONT[weight], fontSize: size, color: color ?? (muted ? c.textMuted : c.text), lineHeight: Math.round(size * 1.45), textAlign: center ? 'center' : 'left', letterSpacing: size >= 22 ? -0.4 : 0 }, style]}
    >
      {children}
    </Text>
  );
}

/** Pressable that springs down a little when touched (the website's active:scale-[0.97]). */
export function PressScale({
  children,
  onPress,
  style,
  disabled,
  label,
  haptic = true,
}: {
  children: ReactNode;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  label?: string;
  haptic?: boolean;
}) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPressIn={() => s.set(withSpring(0.96, { damping: 18, stiffness: 400 }))}
      onPressOut={() => s.set(withSpring(1, { damping: 12, stiffness: 260 }))}
      onPress={() => {
        if (haptic) tap();
        onPress();
      }}
    >
      <Animated.View style={[anim, style]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Gradient({ children, style, radius: r = radius.pill }: { children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number }) {
  return (
    <LinearGradient colors={GRADIENT} locations={GRADIENT_LOCATIONS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ borderRadius: r }, style]}>
      {children}
    </LinearGradient>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon: Icon,
  busy,
  disabled,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const c = useColors();
  const fg = variant === 'primary' ? '#FFFFFF' : variant === 'danger' ? c.danger : variant === 'ghost' ? c.brand : c.text;
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: small ? 40 : 52, paddingHorizontal: small ? space.lg : space.xl }}>
      {busy ? <ActivityIndicator color={fg} /> : Icon ? <Icon color={fg} size={small ? 16 : 18} strokeWidth={2.2} /> : null}
      <Text style={{ color: fg, fontSize: small ? 14 : 16, fontFamily: FONT['700'] }}>{title}</Text>
    </View>
  );
  const off = disabled || busy;
  const base: ViewStyle = { borderRadius: radius.pill, opacity: disabled ? 0.45 : 1, overflow: 'hidden' };
  return (
    <PressScale onPress={onPress} disabled={off} label={title}>
      {variant === 'primary' ? (
        <Gradient style={[base, { shadowColor: '#EF3E36', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 4 }]}>{inner}</Gradient>
      ) : (
        <View style={[base, { backgroundColor: variant === 'danger' ? c.dangerSoft : variant === 'ghost' ? 'transparent' : c.card, borderWidth: variant === 'secondary' ? 1 : 0, borderColor: c.border }]}>{inner}</View>
      )}
    </PressScale>
  );
}

export function Badge({ label, icon: Icon, tone = 'brand' }: { label: string; icon?: LucideIcon; tone?: 'brand' | 'muted' | 'success' }) {
  const c = useColors();
  const [bg, fg] = tone === 'brand' ? [c.brandSoft, c.brandDeep] : tone === 'success' ? [c.successSoft, c.success] : [c.container, c.textMuted];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
      {Icon ? <Icon size={11} color={fg} strokeWidth={2.4} /> : null}
      <Text style={{ color: fg, fontSize: 11, fontFamily: FONT['700'], letterSpacing: 0.2 }}>{label}</Text>
    </View>
  );
}

/** Icon on the brand gradient, like the website's tool-card tiles. */
export function IconTile({ icon: Icon, size = 44 }: { icon: LucideIcon; size?: number }) {
  return (
    <Gradient radius={size * 0.32} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Icon color="#FFFFFF" size={size * 0.48} strokeWidth={2.1} />
    </Gradient>
  );
}

export function Notice({ tone, children, icon: Icon }: { tone: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; icon?: LucideIcon }) {
  const c = useColors();
  const [bg, fg] = { info: [c.container, c.text], warning: [c.warningSoft, c.warning], danger: [c.dangerSoft, c.danger], success: [c.successSoft, c.success] }[tone];
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, backgroundColor: bg, borderRadius: radius.md, padding: space.md }}>
      {Icon ? <Icon size={18} color={fg} style={{ marginTop: 1 }} /> : null}
      <Text style={{ flex: 1, color: fg, fontSize: 14, lineHeight: 20, fontFamily: FONT['500'] }}>{children}</Text>
    </View>
  );
}

// ── Animated success tick and progress ring ───────────────────────────────

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The circle draws, then the tick, then a little pop (the website's DoneCheck). */
export function DoneCheck({ size = 28, color }: { size?: number; color?: string }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const ring = useSharedValue(reduce ? 0 : 60);
  const tick = useSharedValue(reduce ? 0 : 16);
  const pop = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    ring.value = withTiming(0, { duration: 500, easing: Easing.bezier(0.65, 0, 0.35, 1) });
    tick.value = withDelay(420, withTiming(0, { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
    pop.value = withDelay(560, withSpring(1, { damping: 6, stiffness: 300, velocity: 6 }));
  }, [reduce, ring, tick, pop]);
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: ring.value }));
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: tick.value }));
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const col = color ?? c.success;
  return (
    <Animated.View style={popStyle}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <AnimatedCircle cx="12" cy="12" r="9.5" stroke={col} strokeWidth={2.2} strokeDasharray="60" animatedProps={ringProps} strokeLinecap="round" />
        <AnimatedPath d="m7.5 12.5 3 3 6-6.5" stroke={col} strokeWidth={2.2} strokeDasharray="16" animatedProps={tickProps} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

/** Brand-gradient ring that eases to `progress` (0–100). */
export function ProgressRing({ progress, size = 150, children }: { progress: number; size?: number; children?: ReactNode }) {
  const c = useColors();
  const R = 70;
  const LEN = 2 * Math.PI * R;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(Math.max(2, Math.min(100, progress)), { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [progress, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: LEN * (1 - p.value / 100) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 160 160" style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <SvgGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#EF3E36" />
            <Stop offset="0.55" stopColor="#F97316" />
            <Stop offset="1" stopColor="#FFB020" />
          </SvgGradient>
        </Defs>
        <Circle cx="80" cy="80" r={R} stroke={c.border} strokeWidth={8} fill="none" />
        <AnimatedCircle cx="80" cy="80" r={R} stroke="url(#ring)" strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={LEN} animatedProps={props} />
      </Svg>
      {children}
    </View>
  );
}

// ── Licence UI ────────────────────────────────────────────────────────────

/** The trial / plan line at the top of the home screen. */
export function LicenceBanner() {
  const { status } = useLicence();
  const c = useColors();
  if (status.kind === 'licensed') return null;
  const locked = status.kind === 'locked';
  return (
    <PressScale onPress={() => router.push('/account')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: locked ? c.dangerSoft : status.daysLeft <= 3 ? c.warningSoft : c.brandSoft }}>
      {locked ? <Lock size={18} color={c.danger} /> : <Clock3 size={18} color={c.brandDeep} />}
      <Text style={{ flex: 1, color: locked ? c.danger : c.text, fontSize: 14, fontFamily: FONT['600'] }}>
        {locked ? lockTitle(status.reason) : `Free trial: ${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'} left`}
      </Text>
      <Text style={{ color: c.brandDeep, fontFamily: FONT['700'] }}>{locked ? 'Unlock' : 'Sign in'}</Text>
    </PressScale>
  );
}

export const lockTitle = (r: LockReason) =>
  ({
    trial_ended: 'Your 14-day free trial has ended',
    no_plan: 'Your account doesn’t have an active plan',
    check_needed: 'Connect to the internet to confirm your plan',
    clock: 'Your phone’s date and time were changed',
  })[r];

const lockBody = (r: LockReason) =>
  ({
    trial_ended: 'Sign in with your FlipMyFile account to keep using every tool.',
    no_plan: CAN_LINK_TO_PRICING
      ? 'Get a plan right here, or ask your team owner to add you as an agent.'
      : 'Ask your team owner to add you as an agent, then sign in again.',
    check_needed: 'Your plan is checked online at least once a week. Connect, then tap “Check now”.',
    clock: 'Set the correct date and time in your phone’s settings, then come back.',
  })[r];

/** Shown instead of a tool (and on the account screen) when the app is locked. */
export function LockedPanel({ status }: { status: Extract<Status, { kind: 'locked' }> }) {
  const { refresh, busy, signedIn } = useLicence();
  const Icon = status.reason === 'clock' ? AlertTriangle : status.reason === 'check_needed' ? Wifi : Lock;
  return (
    <Card>
      <IconTile icon={Icon} size={52} />
      <T size={21} weight="800">{lockTitle(status.reason)}</T>
      <T muted>{lockBody(status.reason)}</T>
      {status.reason === 'check_needed' ? (
        <Button title="Check now" busy={busy} onPress={() => void refresh()} />
      ) : status.reason !== 'clock' && !signedIn ? (
        <>
          <Button title="Sign in" icon={ShieldCheck} onPress={() => router.push('/account/signin')} />
          <Button title="Create account" variant="secondary" onPress={() => router.push('/account/signup')} />
        </>
      ) : null}
      {CAN_LINK_TO_PRICING && signedIn && status.reason !== 'clock' && status.reason !== 'check_needed' && (
        <Button title="Get a plan" variant="secondary" onPress={() => router.push('/account/plans')} />
      )}
    </Card>
  );
}

// ── Options form (generated from the website's field definitions) ─────────

export function Field({ label, children, help, error }: { label: string; children: ReactNode; help?: string; error?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      <T weight="700" size={14}>{label}</T>
      {children}
      {error ? (
        <T size={12.5} color={c.danger}>{error}</T>
      ) : help ? (
        <T size={12.5} muted>{help}</T>
      ) : null}
    </View>
  );
}

export function Input(props: React.ComponentProps<typeof TextInput>) {
  const c = useColors();
  return (
    <TextInput
      placeholderTextColor={c.textMuted}
      autoCapitalize="none"
      {...props}
      style={[{ minHeight: props.multiline ? 104 : 50, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.cardMuted, color: c.text, paddingHorizontal: space.md, paddingVertical: props.multiline ? space.md : 0, fontSize: 16, fontFamily: FONT['500'], textAlignVertical: props.multiline ? 'top' : 'center' }, props.style]}
    />
  );
}

/** A password field with a show/hide (eye) toggle. */
export function PasswordInput(props: Omit<React.ComponentProps<typeof TextInput>, 'secureTextEntry'>) {
  const c = useColors();
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ justifyContent: 'center' }}>
      <Input autoCorrect={false} {...props} secureTextEntry={!visible} style={[{ paddingRight: 52 }, props.style]} />
      <Pressable
        onPress={() => setVisible((v) => !v)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        accessibilityState={{ selected: visible }}
        style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 50, alignItems: 'center', justifyContent: 'center' }}
      >
        {visible ? <EyeOff size={20} color={c.textMuted} /> : <Eye size={20} color={c.textMuted} />}
      </Pressable>
    </View>
  );
}

export function OptionsForm({ fields, values, onChange }: { fields: ToolField[]; values: Record<string, string>; onChange: (name: string, value: string) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: space.lg }}>
      {fields
        .filter((f) => visible(f, values))
        .map((f) => (
          <Field key={f.name} label={f.label} help={f.help}>
            {f.type === 'select' && f.options ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {f.options.map((o) => {
                  const on = values[f.name] === o.value;
                  return (
                    <PressScale
                      key={o.value}
                      onPress={() => onChange(f.name, o.value)}
                      label={o.label}
                      style={{ paddingHorizontal: space.lg, paddingVertical: space.sm + 2, borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? c.brand : c.border, backgroundColor: on ? c.brandSoft : c.card }}
                    >
                      <Text style={{ color: on ? c.brandDeep : c.text, fontFamily: on ? FONT['700'] : FONT['500'], fontSize: 14 }}>{o.label}</Text>
                      {o.hint ? <Text style={{ color: c.textMuted, fontFamily: FONT['400'], fontSize: 11.5 }}>{o.hint}</Text> : null}
                    </PressScale>
                  );
                })}
              </View>
            ) : (
              <Input
                value={values[f.name] ?? ''}
                onChangeText={(v) => onChange(f.name, v)}
                placeholder={f.placeholder}
                keyboardType={f.type === 'number' ? 'decimal-pad' : 'default'}
                multiline={f.type === 'textarea'}
                secureTextEntry={f.type === 'password'}
              />
            )}
          </Field>
        ))}
    </View>
  );
}

export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
