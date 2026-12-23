import { devicesLabel } from '@/account/plural';
import { useState } from 'react';
import { Alert, RefreshControl, ScrollView, Share, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Ban, KeyRound, Laptop, Mail, MoreHorizontal, UserPlus, Users } from 'lucide-react-native';
import { account, dateText, type Agent } from '@/account/api';
import { confirmAction, useMe } from '@/account/useAccount';
import { Avatar, StatusPill } from '@/account/parts';
import { Button, Card, Field, Input, Notice, PressScale, Reveal, T } from '@/ui';
import { cardShadow, radius, space, useColors } from '@/theme';

function AgentCard({ agent, isOwner, onAction }: { agent: Agent; isOwner: boolean; onAction: (a: Agent) => void }) {
  const c = useColors();
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.sm }, cardShadow(c)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Avatar name={agent.name} size={42} />
        <View style={{ flex: 1 }}>
          <T weight="700" lines={1}>{agent.name}{isOwner ? ' (you)' : ''}</T>
          <T size={12.5} muted lines={1} ellipsize="middle">{agent.email}</T>
        </View>
        <PressScale onPress={() => onAction(agent)} label={`Actions for ${agent.name}`} style={{ padding: 6 }}>
          <MoreHorizontal size={22} color={c.textMuted} />
        </PressScale>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
        <StatusPill status={agent.status} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Laptop size={14} color={c.textMuted} />
          <T size={12.5} muted>{agent.pc ? `PC active${agent.pc.lastSeenAt ? ` · seen ${dateText(agent.pc.lastSeenAt)}` : ''}` : 'No PC yet'}</T>
        </View>
      </View>
      {agent.productKey ? (
        <PressScale onPress={() => void Share.share({ message: `FlipMyFile Desktop product key for ${agent.name}: ${agent.productKey}` })} label="Share product key">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.cardMuted, borderRadius: radius.md, padding: space.sm, borderWidth: 1, borderColor: c.border }}>
            <KeyRound size={15} color={c.brandDeep} />
            <T size={13} weight="600" selectable style={{ flex: 1, fontVariant: ['tabular-nums'] }}>{agent.productKey}</T>
            <T size={12} weight="700" color={c.brandDeep}>Share</T>
          </View>
        </PressScale>
      ) : null}
    </View>
  );
}

export default function TeamScreen() {
  const c = useColors();
  const { me, loading, reload, act } = useMe();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const sub = me?.subscription;
  const used = me?.agents.length ?? 0;
  const full = sub ? used >= sub.seats : true;

  const add = async () => {
    setAdding(true);
    const r = await act((t) => account.addAgent(t, name.trim(), email.trim()));
    setAdding(false);
    if (r) {
      setName('');
      setEmail('');
      Alert.alert('Agent added', r.emailed ? `We emailed ${r.agent.email} their product key and a link to set their password.` : `Share the product key with ${r.agent.name}: ${r.agent.productKey ?? ''}`);
    }
  };

  const actions = (a: Agent) => {
    const owner = a.email === me?.customer.email;
    Alert.alert(a.name, a.email, [
      ...(a.pc ? [{ text: 'Free the PC', onPress: () => confirmAction(`Free ${a.name}'s PC?`, 'FlipMyFile Desktop is disconnected from the PC this key is activated on, and stops working there. The same product key can then be activated on another PC.', 'Free PC', () => void act((t) => account.freePc(t, a.id), 'PC freed')) }] : []),
      { text: 'Email the key again', onPress: () => void act((t) => account.resend(t, a.id), 'Email sent') },
      { text: 'Make a new key', onPress: () => confirmAction('Make a new key?', 'The old key stops working right away.', 'New key', () => void act((t) => account.reissue(t, a.id), 'New key made')) },
      ...(!owner
        ? [
            a.status === 'active'
              ? { text: 'Block', style: 'destructive' as const, onPress: () => confirmAction(`Block ${a.name}?`, 'Their FlipMyFile Desktop app and phone app lock at the next check, and they can’t use their product key until you unblock them.', 'Block agent', () => void act((t) => account.blockAgent(t, a.id, true))) }
              : { text: 'Unblock', onPress: () => void act((t) => account.blockAgent(t, a.id, false)) },
            { text: 'Remove agent', style: 'destructive' as const, onPress: () => confirmAction('Remove this agent?', 'Their key is deleted and the device is free for someone else.', 'Remove', () => void act((t) => account.removeAgent(t, a.id))) },
          ]
        : []),
      { text: 'Close', style: 'cancel' as const },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 80 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor={c.brand} colors={[c.brand]} />} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Team' }} />
      {!sub && me ? (
        <Card>
          <T size={18} weight="800">No plan yet</T>
          <T muted>Choose a plan to add agents. Each agent gets the desktop app on one PC and every tool on their phone.</T>
          <Button title="Choose a plan" onPress={() => router.replace('/account/plans')} />
        </Card>
      ) : null}
      {sub ? (
        <>
          <Reveal>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Users size={20} color={c.brandDeep} />
                <T size={18} weight="800">{used} of {devicesLabel(sub.seats)} used</T>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: c.container, overflow: 'hidden' }}>
                <View style={{ width: `${Math.min(100, (used / sub.seats) * 100)}%`, height: 8, backgroundColor: c.brand }} />
              </View>
              <T size={13} muted>Agents get their key by email and sign in on their phone with the password they set from it. Blocked or removed agents lock at their next check.</T>
            </Card>
          </Reveal>
          {me!.agents.map((a, i) => (
            <Reveal key={a.id} index={i + 1}>
              <AgentCard agent={a} isOwner={a.email === me!.customer.email} onAction={actions} />
            </Reveal>
          ))}
          <Reveal index={me!.agents.length + 1}>
            <Card>
              <T size={17} weight="800">Add an agent</T>
              {full ? (
                <Notice tone="info" icon={Ban}>Every device on your plan is in use. Remove an agent or change to a bigger plan.</Notice>
              ) : (
                <>
                  <Field label="Name">
                    <Input value={name} onChangeText={setName} placeholder="Agent's name" autoCapitalize="words" />
                  </Field>
                  <Field label="Email">
                    <Input value={email} onChangeText={setEmail} placeholder="agent@example.com" keyboardType="email-address" />
                  </Field>
                  <Button title="Add agent" icon={UserPlus} busy={adding} disabled={name.trim().length < 2 || !email.includes('@')} onPress={() => void add()} />
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <Mail size={13} color={c.textMuted} />
                    <T size={12.5} muted style={{ flex: 1 }}>They get an email with their product key and a link to set their password.</T>
                  </View>
                </>
              )}
            </Card>
          </Reveal>
        </>
      ) : null}
    </ScrollView>
  );
}
