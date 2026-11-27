import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { Check, ChevronDown, Search, X } from 'lucide-react-native';
import { countries, type BillingAddress } from './api';
import { Field, Input, PressScale, T } from '@/ui';
import { FONT, radius, space, useColors } from '@/theme';

const KEY = 'fmf.billing';
export const EMPTY_ADDRESS: BillingAddress = { firstName: '', lastName: '', address1: '', city: '', countryCode: '' };

/** The last billing address used on this phone (pre-fills the next payment). */
export async function loadAddress(): Promise<BillingAddress> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? { ...EMPTY_ADDRESS, ...(JSON.parse(raw) as BillingAddress) } : EMPTY_ADDRESS;
  } catch {
    return EMPTY_ADDRESS;
  }
}
export const saveAddress = (a: BillingAddress) => SecureStore.setItemAsync(KEY, JSON.stringify(a)).catch(() => {});

export const addressComplete = (a: BillingAddress) =>
  a.firstName.trim().length > 0 && a.lastName.trim().length > 0 && a.address1.trim().length >= 3 && a.city.trim().length >= 2 && a.countryCode.length === 2;

function CountryPicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const all = useMemo(() => countries(), []);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const shown = q ? all.filter((x) => x.name.toLowerCase().includes(q.toLowerCase()) || x.code.toLowerCase() === q.toLowerCase()) : all;
  const current = all.find((x) => x.code === value);
  return (
    <>
      <PressScale
        onPress={() => setOpen(true)}
        label="Country"
        style={{ minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.cardMuted, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center' }}
      >
        <Text style={{ flex: 1, fontFamily: FONT['500'], fontSize: 16, color: current ? c.text : c.textMuted }}>{current?.name ?? 'Choose a country'}</Text>
        <ChevronDown size={18} color={c.textMuted} />
      </PressScale>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top + space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm }}>
            <T size={20} weight="800" style={{ flex: 1 }}>Country</T>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityLabel="Close">
              <X size={22} color={c.text} />
            </Pressable>
          </View>
          <View style={{ marginHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: space.md }}>
            <Search size={17} color={c.textMuted} />
            <Input value={q} onChangeText={setQ} placeholder="Search" style={{ flex: 1, borderWidth: 0, backgroundColor: 'transparent', minHeight: 46 }} autoFocus />
          </View>
          <FlatList
            data={shown}
            keyExtractor={(x) => x.code}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: space.lg, paddingBottom: insets.bottom + space.xl }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onChange(item.code);
                  setOpen(false);
                  setQ('');
                }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: c.border }}
              >
                <Text style={{ flex: 1, fontFamily: FONT[item.code === value ? '700' : '500'], fontSize: 16, color: c.text }}>{item.name}</Text>
                {item.code === value ? <Check size={18} color={c.brand} /> : null}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </>
  );
}

/** Billing details for the payment page (the same fields as the website's checkout). */
export function BillingForm({ value, onChange, errors = {} }: { value: BillingAddress; onChange: (v: BillingAddress) => void; errors?: Record<string, string> }) {
  const set = (k: keyof BillingAddress) => (v: string) => onChange({ ...value, [k]: v });
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Field label="First name" help={errors['billing.firstName']}>
            <Input value={value.firstName} onChangeText={set('firstName')} autoCapitalize="words" autoComplete="given-name" />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Last name" help={errors['billing.lastName']}>
            <Input value={value.lastName} onChangeText={set('lastName')} autoCapitalize="words" autoComplete="family-name" />
          </Field>
        </View>
      </View>
      <Field label="Street address" help={errors['billing.address1']}>
        <Input value={value.address1} onChangeText={set('address1')} autoCapitalize="words" autoComplete="street-address" />
      </Field>
      <Field label="City" help={errors['billing.city']}>
        <Input value={value.city} onChangeText={set('city')} autoCapitalize="words" autoComplete="postal-address-locality" />
      </Field>
      <Field label="Country" help={errors['billing.countryCode']}>
        <CountryPicker value={value.countryCode} onChange={set('countryCode')} />
      </Field>
    </View>
  );
}
