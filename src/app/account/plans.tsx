import { devicesLabel } from '@/account/plural';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Check, CreditCard, Lock, Minus, Plus, ShieldCheck } from 'lucide-react-native';
import { SvgXml } from 'react-native-svg';
import MARKS from '../../../assets/pay/marks.json';
import { CAN_LINK_TO_PRICING } from '@/config';
import { useLicence } from '@/licence/LicenceContext';
import { account, METHOD_INFO, methodsOf, money, payInApp, type PaymentMethod, type PlanId, type PlanQuote, type PlansInfo } from '@/account/api';
import { PlanQuoteCard } from '@/account/PlanQuoteCard';
import { addressComplete, BillingForm, EMPTY_ADDRESS, loadAddress, saveAddress } from '@/account/BillingForm';
import { errorText } from '@/account/AuthForm';
import { FieldError } from '@/account/api';
import { AnimatedLogo } from '@/brand/Logo';
import { Button, Card, DoneCheck, Gradient, Notice, PressScale, Reveal, Screen, T } from '@/ui';
import { cardShadow, radius, space, useColors } from '@/theme';

const MYFATOORAH = require('../../../assets/pay/myfatoorah.png');

type Mode = 'buy' | 'change' | 'renew';
type Step = 'plan' | 'billing' | 'paying' | 'done';

/**
 * Plans and payment inside the app (website APK only; store builds never show prices or buying).
 *  buy:    pick a plan → billing details → hosted payment page in an in-app browser → confirmed
 *  change: pick a plan → applied now / at renewal / paid for the difference
 *  renew:  billing details → pay the next period
 */
export default function PlansScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const mode: Mode = params.mode === 'change' || params.mode === 'renew' ? params.mode : 'buy';
  const { token, refresh } = useLicence();
  const [info, setInfo] = useState<PlansInfo | null>(null);
  const [plan, setPlan] = useState<PlanId>('PRO');
  const [seats, setSeats] = useState(6);
  const [address, setAddress] = useState(EMPTY_ADDRESS);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>(mode === 'renew' ? 'billing' : 'plan');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [doneText, setDoneText] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [needsVerify, setNeedsVerify] = useState(false);
  // Change plan: the server's exact price for the picked plan (prorated for the days left),
  // kept with the plan it was asked for so a stale answer is never shown.
  const quoteKey = `${plan}:${plan === 'CUSTOM' ? seats : ''}`;
  const [quoted, setQuoted] = useState<{ key: string; quote: PlanQuote | null } | null>(null);
  const quote = quoted?.key === quoteKey ? quoted.quote : null;
  const quoting = mode === 'change' && quoted?.key !== quoteKey;

  useEffect(() => {
    if (mode !== 'change' || !token || !info) return;
    let live = true;
    const key = `${plan}:${plan === 'CUSTOM' ? seats : ''}`;
    const timer = setTimeout(() => {
      account.planQuote(token, plan, plan === 'CUSTOM' ? seats : undefined).then(
        (q) => live && setQuoted({ key, quote: q }),
        () => live && setQuoted({ key, quote: null }),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [mode, token, info, plan, seats]);

  useEffect(() => {
    void account.plans().then((p) => {
      setInfo(p);
      setSeats(p.custom.minSeats);
      const offered = methodsOf(p);
      if (offered[0]) setMethod(offered[0]);
    }, (err) => setError(errorText(err)));
    void loadAddress().then(setAddress);
  }, []);

  if (!CAN_LINK_TO_PRICING) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Plans' }} />
        <Notice tone="info">Plans are managed by the account owner.</Notice>
      </Screen>
    );
  }
  if (!token) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Plans' }} />
        <Card>
          <T size={18} weight="800">Create an account first</T>
          <T muted>Your plan belongs to your account, so you can use it on this phone, the desktop app and the website.</T>
          <Button title="Create account" onPress={() => router.replace('/account/signup')} />
          <Button title="Sign in" variant="secondary" onPress={() => router.replace('/account/signin')} />
        </Card>
      </Screen>
    );
  }

  const priceOf = (id: PlanId) => {
    const p = info?.plans.find((x) => x.id === id);
    if (!p || !info) return 0;
    return p.priceCents ?? seats * info.custom.perSeatCents;
  };
  const charge = info && method === 'card' && info.chargeCurrency !== info.currency ? ` (charged as ${money(Math.round(priceOf(plan) * info.fxRate), info.chargeCurrency)})` : '';

  const pay = async (payUrl: string, success: string) => {
    setStep('paying');
    const outcome = await payInApp(token, payUrl);
    await refresh();
    if (outcome.kind === 'paid') {
      setDoneText(success);
      setStep('done');
    } else {
      setStep('billing');
      setError(
        outcome.kind === 'failed'
          ? outcome.message
          : outcome.kind === 'cancelled'
            ? 'Payment cancelled. Nothing was charged.'
            : 'We haven’t heard from the bank yet. Check your plan on the Account tab in a minute.',
      );
    }
  };

  const submit = async () => {
    setError('');
    setFieldErrors({});
    setBusy(true);
    try {
      const seatsFor = plan === 'CUSTOM' ? seats : undefined;
      if (mode === 'change' && step === 'plan') {
        const r = await account.changePlan(token, { plan, seats: seatsFor });
        if (r.applied === 'payment' && r.payUrl) return void (await pay(r.payUrl, 'Your plan is upgraded.'));
        await refresh();
        setDoneText(r.applied === 'at_renewal' ? 'Your plan changes at the next renewal.' : r.applied === 'none' ? 'Nothing to change.' : 'Your plan is upgraded.');
        return void setStep('done');
      }
      if (step === 'plan') return void setStep('billing');
      // Billing step
      void saveAddress(address);
      if (mode === 'renew') return void (await pay((await account.payNow(token, address, method)).payUrl, 'Your plan is renewed.'));
      if (mode === 'change') {
        const r = await account.changePlan(token, { plan, seats: seatsFor, billing: address, method });
        if (r.payUrl) return void (await pay(r.payUrl, 'Your plan is upgraded.'));
        await refresh();
        setDoneText('Your plan is upgraded.');
        return void setStep('done');
      }
      await pay((await account.checkout(token, { plan, seats: seatsFor, billing: address, method })).payUrl, 'Your plan is active. Every tool is unlocked.');
    } catch (err) {
      if (err instanceof FieldError) setFieldErrors(err.fields);
      if (err instanceof Error && 'code' in err && (err as { code: string }).code === 'billing_required') setStep('billing');
      setNeedsVerify(err instanceof Error && 'code' in err && (err as { code: string }).code === 'email_unverified');
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'change' ? 'Change plan' : mode === 'renew' ? 'Pay for the next period' : 'Choose your plan';

  if (step === 'paying') {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <Animated.View entering={FadeIn} style={{ alignItems: 'center', gap: space.lg, paddingTop: 80 }}>
          <AnimatedLogo size={72} loop />
          <T size={20} weight="800" center>Finishing your payment…</T>
          <T muted center>Complete the payment in the secure page. You’ll come straight back here.</T>
        </Animated.View>
      </Screen>
    );
  }
  if (step === 'done') {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <Animated.View entering={FadeInDown} style={{ alignItems: 'center', gap: space.lg, paddingTop: 60 }}>
          <DoneCheck size={88} />
          <T size={24} weight="800" center>All set</T>
          <T muted center>{doneText}</T>
          <View style={{ alignSelf: 'stretch', gap: space.sm }}>
            <Button title="Add my team" variant="secondary" onPress={() => router.replace('/account/team')} />
            <Button title="Done" onPress={() => router.dismissTo('/account')} />
          </View>
        </Animated.View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      {step === 'plan' && (
        <>
          <T muted>Every plan unlocks all tools on this phone for you and your agents, the desktop app on one PC per device, and unlimited online tools. Renews every {info?.periodDays ?? 30} days; cancel any time.</T>
          {(info?.plans ?? []).map((p, i) => {
            const on = plan === p.id;
            return (
              <Reveal key={p.id} index={i}>
                <PressScale onPress={() => setPlan(p.id)} label={p.name} style={[{ borderRadius: radius.xl, borderWidth: 2, borderColor: on ? c.brand : c.border, backgroundColor: c.card, padding: space.lg, gap: space.sm }, cardShadow(c)]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View>
                      <T size={20} weight="800">{p.name}</T>
                      <T size={13} muted>{p.seats ? `${devicesLabel(p.seats)}` : `${devicesLabel(seats)}`}</T>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T size={24} weight="800" color={c.brandDeep}>{money(p.priceCents ?? seats * (info?.custom.perSeatCents ?? 350))}</T>
                      <T size={12} muted>every 30 days</T>
                    </View>
                  </View>
                  <T size={13.5} muted>{p.tagline}</T>
                  {p.features.map((f) => (
                    <View key={f} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <Check size={15} color={c.success} />
                      <T size={13.5} style={{ flex: 1 }}>{f}</T>
                    </View>
                  ))}
                  {p.id === 'CUSTOM' && on && info && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg, marginTop: space.sm }}>
                      <Pressable accessibilityLabel="Fewer devices" onPress={() => setSeats((s) => Math.max(info.custom.minSeats, s - 1))} hitSlop={8}>
                        <Gradient radius={18} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}><Minus size={18} color="#fff" /></Gradient>
                      </Pressable>
                      <T size={22} weight="800">{seats}</T>
                      <Pressable accessibilityLabel="More devices" onPress={() => setSeats((s) => Math.min(info.custom.maxSeats, s + 1))} hitSlop={8}>
                        <Gradient radius={18} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}><Plus size={18} color="#fff" /></Gradient>
                      </Pressable>
                    </View>
                  )}
                </PressScale>
              </Reveal>
            );
          })}
        </>
      )}

      {step === 'billing' && (
        <Reveal>
          <Card>
            {mode !== 'renew' ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T weight="800" size={17}>{info?.plans.find((p) => p.id === plan)?.name} · {devicesLabel(plan === 'CUSTOM' ? seats : info?.plans.find((p) => p.id === plan)?.seats)}</T>
                <T weight="800" size={17} color={c.brandDeep}>{mode === 'change' && quote?.amountCents ? `${money(quote.amountCents, quote.currency)} now` : money(priceOf(plan))}</T>
              </View>
            ) : null}
            <T size={13} muted>Billing details for your receipt and the payment{charge}.</T>
            <BillingForm value={address} onChange={setAddress} errors={fieldErrors} />
            <MethodPicker methods={methodsOf(info)} value={method} onChange={setMethod} />
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Lock size={13} color={c.success} />
              <T size={12.5} muted style={{ flex: 1 }}>You pay on {METHOD_INFO[method].provider}’s secure page; card details never touch this app. By paying you accept the subscription terms; it renews every 30 days until you turn renewal off.</T>
            </View>
          </Card>
        </Reveal>
      )}

      {mode === 'change' && step === 'plan' && info ? <PlanQuoteCard quote={quote} loading={quoting} /> : null}

      {error ? <Notice tone="danger">{error}</Notice> : null}
      {needsVerify ? <Button title="Verify my email" icon={ShieldCheck} variant="secondary" onPress={() => router.push('/account/verify?sent=0')} /> : null}
      {info && !info.paymentsEnabled ? <Notice tone="warning">Payments are being set up. Please try again later.</Notice> : null}

      <Button
        title={step === 'plan' ? (mode === 'change' ? (quote?.amountCents ? `Upgrade · pay ${money(quote.amountCents, quote.currency)}` : 'Change to this plan') : 'Continue') : 'Continue to payment'}
        icon={step === 'plan' ? ShieldCheck : CreditCard}
        busy={busy}
        disabled={!info || (step === 'billing' && !addressComplete(address))}
        onPress={() => void submit()}
      />
      {step === 'billing' && mode !== 'renew' && <Button title="Back to plans" variant="ghost" onPress={() => setStep('plan')} />}
    </Screen>
  );
}

type MarkId = keyof typeof MARKS;
const MarkBadge = ({ id }: { id: MarkId }) => <SvgXml xml={MARKS[id]} width={38} height={24} />;
const TextMark = ({ label }: { label: string }) => {
  const c = useColors();
  return (
    <View style={{ height: 24, paddingHorizontal: 6, borderRadius: 4, borderWidth: 1, borderColor: c.border, backgroundColor: '#fff', justifyContent: 'center' }}>
      <T size={10} weight="800" color="#171717">{label}</T>
    </View>
  );
};

/** What each tile shows: the provider's logo line, a title, and the cards it takes. */
const TILE: Record<PaymentMethod, { title: string; hint: string; marks: MarkId[]; extra?: string[] }> = {
  card: { title: 'Credit or debit card', hint: 'Visa or Mastercard, on Network International’s secure page.', marks: [] },
  paypal: { title: 'PayPal account', hint: 'Log in to PayPal and pay from your balance, bank or saved card.', marks: [] },
  paypal_card: { title: 'Card via PayPal', hint: 'Type your card into PayPal’s secure form. No PayPal account needed.', marks: ['visa', 'mastercard', 'amex', 'discover'] },
  myfatoorah: { title: 'KNET, mada & Apple Pay', hint: 'Or Visa / Mastercard, on MyFatoorah’s secure page.', marks: ['applepay', 'visa', 'mastercard'], extra: ['KNET', 'mada'] },
};

function MethodLogo({ method }: { method: PaymentMethod }) {
  const c = useColors();
  if (method === 'myfatoorah') return <Image source={MYFATOORAH} style={{ height: 20, width: 139 }} resizeMode="contain" accessibilityLabel="MyFatoorah" />;
  if (method === 'card')
    return (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <MarkBadge id="visa" />
        <MarkBadge id="mastercard" />
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <MarkBadge id="paypal" />
      <T size={18} weight="800" style={{ fontStyle: 'italic' }} color="#003087">
        Pay<T size={18} weight="800" style={{ fontStyle: 'italic' }} color="#009CDE">Pal</T>
      </T>
      {method === 'paypal_card' ? (
        <View style={{ backgroundColor: c.cardMuted, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 }}>
          <T size={10} weight="800" color={c.textMuted}>GUEST</T>
        </View>
      ) : null}
    </View>
  );
}

/** Card / PayPal / card via PayPal / MyFatoorah, with their logos: shown when the server offers more than one. */
function MethodPicker({ methods, value, onChange }: { methods: PaymentMethod[]; value: PaymentMethod; onChange: (m: PaymentMethod) => void }) {
  const c = useColors();
  if (methods.length < 2) return null;
  return (
    <View style={{ gap: space.sm }} accessibilityRole="radiogroup">
      <T weight="800" size={15}>How to pay</T>
      {methods.map((m) => {
        const on = m === value;
        const t = TILE[m];
        return (
          <PressScale
            key={m}
            onPress={() => onChange(m)}
            label={t.title}
            style={{ gap: 6, padding: space.md, borderRadius: radius.lg, borderWidth: on ? 2 : 1, borderColor: on ? c.text : c.border, backgroundColor: '#fff' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 }}>
              <MethodLogo method={m} />
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? '#171717' : c.border, backgroundColor: on ? '#171717' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Check size={12} color="#fff" strokeWidth={3.5} /> : null}
              </View>
            </View>
            <T weight="800" color="#171717">{t.title}</T>
            <T size={12.5} color="#6b7280">{t.hint}</T>
            {t.marks.length || t.extra ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {t.marks.map((x) => <MarkBadge key={x} id={x} />)}
                {t.extra?.map((x) => <TextMark key={x} label={x} />)}
              </View>
            ) : null}
          </PressScale>
        );
      })}
    </View>
  );
}
