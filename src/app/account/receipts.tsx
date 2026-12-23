import { devicesLabel } from '@/account/plural';
import { useState } from 'react';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Receipt as ReceiptIcon, Share2 } from 'lucide-react-native';
import { account, dateText, money, type Payment } from '@/account/api';
import { useMe } from '@/account/useAccount';
import { Divider, Row, Section, StatusPill } from '@/account/parts';
import { escapeHtml } from '@/engines/documents';
import { Notice, T } from '@/ui';
import { space, useColors } from '@/theme';

const KIND: Record<Payment['kind'], string> = { initial: 'New plan', renewal: 'Renewal', upgrade: 'Upgrade' };

/** A receipt as a small branded PDF, shared through the system sheet. */
async function shareReceipt(token: string, p: Payment) {
  const r = await account.receipt(token, p.id);
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font:12pt -apple-system,Roboto,Arial;color:#171717;margin:40px}
    .brand{font-weight:800;font-size:22pt}.brand b{color:#ef3e36}
    table{width:100%;border-collapse:collapse;margin-top:24px}td{padding:8px 0;border-bottom:1px solid #eee}td:last-child{text-align:right;font-weight:600}
    .total td{font-size:14pt;font-weight:800;border:0}.muted{color:#6b7280}
  </style></head><body>
    <div class="brand">flip<b>my</b>file</div>
    <h2>Receipt ${escapeHtml(r.receiptNo)}</h2>
    <p class="muted">${escapeHtml(r.customer.name)} · ${escapeHtml(r.customer.email)}</p>
    <table>
      <tr><td>Date</td><td>${escapeHtml(dateText(r.paidAt ?? r.createdAt))}</td></tr>
      <tr><td>Item</td><td>${escapeHtml(`${KIND[r.kind]} · ${r.plan} plan, ${devicesLabel(r.seats)}, 30 days`)}</td></tr>
      <tr><td>Status</td><td>${escapeHtml(r.status)}</td></tr>
      <tr class="total"><td>Total</td><td>${escapeHtml(money(r.amountCents, r.currency))}</td></tr>
    </table>
    <p class="muted" style="margin-top:32px">FlipMyFile · flipmyfile.space</p>
  </body></html>`;
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Receipt ${r.receiptNo}` });
}

export default function ReceiptsScreen() {
  const c = useColors();
  const { me, loading, reload, token } = useMe();
  const [error, setError] = useState('');
  const payments = me?.payments ?? [];
  const fail = (fallback: string) => (err: unknown) => setError(err instanceof Error ? err.message : fallback);
  const choose = (t: string, p: Payment) =>
    Alert.alert(`Receipt ${p.receiptNo}`, undefined, [
      { text: 'Share as PDF', onPress: () => void shareReceipt(t, p).catch(fail('Couldn’t make the receipt.')) },
      {
        text: 'Email me this receipt',
        onPress: () =>
          void account
            .emailReceipt(t, p.id)
            .then(({ to }) => Alert.alert('Receipt emailed', `We sent receipt ${p.receiptNo} to ${to}.`))
            .catch(fail('Couldn’t email the receipt.')),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 80 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor={c.brand} colors={[c.brand]} />}>
      <Stack.Screen options={{ title: 'Receipts' }} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {me && payments.length === 0 ? <T muted center>No payments yet.</T> : null}
      {payments.length > 0 && (
        <Section>
          {payments.map((p, i) => (
            <View key={p.id}>
              {i > 0 && <Divider />}
              <Row
                icon={ReceiptIcon}
                title={`${money(p.amountCents, p.currency)} · ${KIND[p.kind]}`}
                subtitle={`${p.receiptNo} · ${dateText(p.paidAt ?? p.createdAt)}${p.failureMessage ? ` · ${p.failureMessage}` : ''}`}
                right={p.status === 'paid' ? <Share2 size={18} color={c.brandDeep} /> : <StatusPill status={p.status} />}
                onPress={p.status === 'paid' && token ? () => choose(token, p) : undefined}
              />
            </View>
          ))}
        </Section>
      )}
    </ScrollView>
  );
}
