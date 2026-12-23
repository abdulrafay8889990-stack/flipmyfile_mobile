import { devicesLabel } from '@/account/plural';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, Tabs } from 'expo-router';
import { BadgeCheck, Clock3, CreditCard, LogIn, LogOut, MailCheck, MonitorSmartphone, Receipt, RefreshCw, ShieldCheck, Sparkles, UserPlus, Users } from 'lucide-react-native';
import { APP_VERSION, CAN_LINK_TO_PRICING } from '@/config';
import { useLicence } from '@/licence/LicenceContext';
import { account, dateText, money } from '@/account/api';
import { confirmAction, useMe } from '@/account/useAccount';
import { Avatar, Divider, Row, Section, StatusPill, Toggle } from '@/account/parts';
import { Button, Card, LockedPanel, Notice, Reveal, T } from '@/ui';
import { space, useColors } from '@/theme';

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function StatusCard() {
  const c = useColors();
  const { status } = useLicence();
  if (status.kind === 'locked') return <LockedPanel status={status} />;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        {status.kind === 'licensed' ? <BadgeCheck color={c.success} size={24} /> : <Clock3 color={c.brand} size={24} />}
        <T size={20} weight="800">
          {status.kind === 'licensed'
            ? status.via === 'team'
              ? 'Team member'
              : `${status.plan ?? 'Plan'} active`
            : `Free trial: ${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'} left`}
        </T>
      </View>
      <T muted>
        {status.kind === 'licensed'
          ? `${status.via === 'team' ? `Unlocked by your team’s ${status.plan ?? ''} plan.` : 'Every tool is unlocked on this phone.'}${status.until ? ` Access until ${day(status.until)}.` : ''}`
          : `Every tool is unlocked until ${day(status.endsAt)}. After that, sign in with an account that has a plan.`}
      </T>
    </Card>
  );
}

function SignedOut() {
  return (
    <Reveal index={1}>
      <Card>
        <T size={19} weight="800">Your FlipMyFile account</T>
        <T muted>One account for this app, the desktop app and the website. {CAN_LINK_TO_PRICING ? 'Get a plan right here, add your team and manage everything from your phone.' : 'Plan owners and agents on a team plan unlock every tool.'}</T>
        <Button title="Create account" icon={UserPlus} onPress={() => router.push('/account/signup')} />
        <Button title="Sign in" icon={LogIn} variant="secondary" onPress={() => router.push('/account/signin')} />
      </Card>
    </Reveal>
  );
}

const SIGN_OUT_MESSAGE = 'You will need your email and password to sign in again. Files and history stay on this phone.';

function SignedIn() {
  const { customer, signOut, refresh, busy } = useLicence();
  const { me, loading, error, reload, act } = useMe();
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const sub = me?.subscription ?? null;
  const name = me?.customer.name ?? customer?.name ?? '';
  const email = me?.customer.email ?? customer?.email ?? '';

  return (
    <View style={{ gap: space.lg }}>
      <Reveal index={1}>
        <Section>
          <Row icon={ShieldCheck} title={name} subtitle={email} onPress={() => router.push('/account/profile')} right={<Avatar name={name || email} size={40} />} />
        </Section>
      </Reveal>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {me?.verification?.required ? (
        <Pressable onPress={() => router.push('/account/verify')} accessibilityRole="button" accessibilityLabel="Verify your email">
          <Notice tone="warning" icon={MailCheck}>
            {`Verify your email: enter the 6-digit code we sent to ${email}. You need it to buy a plan and add agents. Tap here.`}
          </Notice>
        </Pressable>
      ) : null}

      <Reveal index={2}>
        <Section label="Plan">
          {sub ? (
            <View style={{ paddingVertical: space.md, gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <T size={20} weight="800">{sub.planName} · {devicesLabel(sub.seats)}</T>
                <StatusPill status={sub.status} />
              </View>
              <T muted>
                {money(sub.priceCents, sub.currency)} every 30 days · {sub.autoRenew ? `renews ${dateText(sub.periodEnd)}` : `ends ${dateText(sub.periodEnd)}`}
              </T>
              {sub.card ? <T size={13} muted>Card {sub.card.masked}{sub.card.expiry ? ` · expires ${sub.card.expiry}` : ''}</T> : null}
              {sub.pendingPlan ? <T size={13} muted>Changes to {sub.pendingPlan} ({devicesLabel(sub.pendingSeats)}) at renewal.</T> : null}
              <Divider />
              <Row
                icon={RefreshCw}
                title="Renew automatically"
                subtitle={sub.chargesAutomatically ? 'The saved card is charged each period.' : 'We email you a payment link before it ends.'}
                right={<Toggle value={sub.autoRenew} onChange={(on) => void act((t) => account.autoRenew(t, on))} />}
              />
              {CAN_LINK_TO_PRICING && (
                <View style={{ gap: space.sm, paddingBottom: space.sm }}>
                  {sub.canPayNow && <Button title="Pay now" icon={CreditCard} onPress={() => router.push({ pathname: '/account/plans', params: { mode: 'renew' } })} />}
                  <Button title="Change plan" icon={Sparkles} variant="secondary" onPress={() => router.push({ pathname: '/account/plans', params: { mode: 'change' } })} />
                </View>
              )}
            </View>
          ) : (
            <View style={{ paddingVertical: space.md, gap: space.sm }}>
              <T size={18} weight="800">{me && !loading ? 'No plan yet' : 'Loading…'}</T>
              <T muted>
                {CAN_LINK_TO_PRICING
                  ? 'Choose Basic, Pro or Custom: every tool on this phone, the desktop app for each device, and unlimited online tools.'
                  : 'If your team owner added you as an agent, your access shows above.'}
              </T>
              {CAN_LINK_TO_PRICING && <Button title="Choose a plan" icon={Sparkles} onPress={() => router.push('/account/plans')} />}
            </View>
          )}
        </Section>
      </Reveal>

      {sub ? (
        <Reveal index={3}>
          <Section label="Team">
            <Row icon={Users} title="Agents and devices" subtitle={`${me?.agents.length ?? 0} of ${devicesLabel(sub.seats)} used · add, block or free a PC`} onPress={() => router.push('/account/team')} />
          </Section>
        </Reveal>
      ) : null}

      <Reveal index={4}>
        <Section label="More">
          {me && me.payments.length > 0 ? (
            <>
              <Row icon={Receipt} title="Receipts" subtitle={`${me.payments.length} payment${me.payments.length === 1 ? '' : 's'}`} onPress={() => router.push('/account/receipts')} />
              <Divider />
            </>
          ) : null}
          <Row
            icon={RefreshCw}
            title="Check my plan now"
            subtitle={message?.text ?? 'Normally checked automatically about once a week.'}
            onPress={async () => {
              const err = await refresh();
              await reload();
              setMessage(err ? { tone: 'danger', text: err } : { tone: 'success', text: 'Checked just now.' });
            }}
            right={busy ? <T size={12} muted>Checking…</T> : undefined}
          />
          <Divider />
          <Row
            icon={MonitorSmartphone}
            title="Sign out everywhere"
            subtitle="Ends every session: phones, desktop apps and browsers."
            onPress={() =>
              confirmAction('Sign out everywhere?', 'You will need to sign in again on every device.', 'Sign out everywhere', async () => {
                await act((t) => account.logoutAll(t));
                await signOut();
              })
            }
          />
          <Divider />
          <Row icon={LogOut} title="Sign out" danger onPress={() => confirmAction('Sign out?', SIGN_OUT_MESSAGE, 'Sign out', () => void signOut(), false)} />
        </Section>
      </Reveal>
    </View>
  );
}

/** Top-right of the Account header while signed in: Sign out, after a confirmation. */
function HeaderSignOut() {
  const c = useColors();
  const { signOut } = useLicence();
  return (
    <Pressable
      onPress={() => confirmAction('Sign out?', SIGN_OUT_MESSAGE, 'Sign out', () => void signOut(), false)}
      accessibilityRole="button"
      accessibilityLabel="Sign out"
      hitSlop={8}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: space.lg, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.6 : 1 })}
    >
      <LogOut size={16} color={c.danger} />
      <T size={14} weight="700" color={c.danger}>Sign out</T>
    </Pressable>
  );
}

export default function AccountScreen() {
  const c = useColors();
  const { signedIn, refresh } = useLicence();
  const [refreshing, setRefreshing] = useState(false);

  return (
    <>
      <Tabs.Screen options={{ headerRight: signedIn ? () => <HeaderSignOut /> : undefined }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 120 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.brand}
            colors={[c.brand]}
            onRefresh={async () => {
              setRefreshing(true);
              await refresh();
              setRefreshing(false);
            }}
          />
        }
      >
        <Reveal>
          <StatusCard />
        </Reveal>
        {signedIn ? <SignedIn /> : <SignedOut />}
        <Card>
          <T weight="700">Privacy</T>
          <T muted size={14}>
            Most tools work on this phone and never upload your files. The few that need the FlipMyFile server delete your files right after processing.
          </T>
          <T muted size={12}>FlipMyFile {APP_VERSION}</T>
        </Card>
      </ScrollView>
    </>
  );
}
