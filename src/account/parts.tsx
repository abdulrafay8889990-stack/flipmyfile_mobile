import type { ReactNode } from 'react';
import { Switch, Text, View } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Gradient, PressScale, T } from '@/ui';
import { cardShadow, FONT, radius, space, useColors } from '@/theme';

/** A tappable row: icon tile, title, subtitle, chevron. */
export function Row({ icon: Icon, title, subtitle, onPress, right, danger }: { icon: LucideIcon; title: string; subtitle?: string; onPress?: () => void; right?: ReactNode; danger?: boolean }) {
  const c = useColors();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm + 2 }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: danger ? c.dangerSoft : c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={19} color={danger ? c.danger : c.brandDeep} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1 }}>
        <T weight="700" size={15} color={danger ? c.danger : undefined}>{title}</T>
        {subtitle ? (
          // An email address stays on one line, shortened in the middle; other text wraps to two.
          /^\S+@\S+$/.test(subtitle) ? <T size={12.5} muted lines={1} ellipsize="middle">{subtitle}</T> : <T size={12.5} muted lines={2}>{subtitle}</T>
        ) : null}
      </View>
      {right ?? (onPress ? <ChevronRight size={18} color={c.textMuted} /> : null)}
    </View>
  );
  return onPress ? <PressScale onPress={onPress} label={title}>{body}</PressScale> : body;
}

/** A card holding rows, with a section label above it. */
export function Section({ label, children }: { label?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      {label ? <T size={12} weight="700" muted style={{ textTransform: 'uppercase', letterSpacing: 0.8, paddingHorizontal: 4 }}>{label}</T> : null}
      <View style={[{ backgroundColor: c.card, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border, paddingHorizontal: space.lg, paddingVertical: space.xs }, cardShadow(c)]}>{children}</View>
    </View>
  );
}

export function Divider() {
  const c = useColors();
  return <View style={{ height: 1, backgroundColor: c.border, marginLeft: 50 }} />;
}

export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const c = useColors();
  return <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: c.brand, false: c.border }} thumbColor="#FFFFFF" />;
}

/** Round initial on the brand gradient. */
export function Avatar({ name, size = 52 }: { name: string; size?: number }) {
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <Gradient radius={size / 2} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontFamily: FONT['800'], fontSize: size * 0.42 }}>{initial}</Text>
    </Gradient>
  );
}

export function StatusPill({ status }: { status: string }) {
  const c = useColors();
  const map: Record<string, [string, string, string]> = {
    active: ['Active', c.successSoft, c.success],
    past_due: ['Payment due', c.warningSoft, c.warning],
    expired: ['Expired', c.dangerSoft, c.danger],
    blocked: ['Blocked', c.dangerSoft, c.danger],
    paid: ['Paid', c.successSoft, c.success],
    failed: ['Failed', c.dangerSoft, c.danger],
    refunded: ['Refunded', c.container, c.textMuted],
  };
  const [label, bg, fg] = map[status] ?? [status, c.container, c.textMuted];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontFamily: FONT['700'], fontSize: 12 }}>{label}</Text>
    </View>
  );
}
