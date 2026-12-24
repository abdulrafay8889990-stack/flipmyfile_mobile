import { View } from 'react-native';
import { devicesLabel } from '@/account/plural';
import { dateText, money, type PlanQuote } from '@/account/api';
import { Card, Notice, T } from '@/ui';
import { space, useColors } from '@/theme';

const NAMES: Record<string, string> = { BASIC: 'Basic', PRO: 'Pro', CUSTOM: 'Custom' };
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** The price of a plan change, line by line, from the server's quote. */
export function PlanQuoteCard({ quote, loading }: { quote: PlanQuote | null; loading: boolean }) {
  const c = useColors();
  if (!quote) return <Notice tone="info">{loading ? 'Working out the price…' : 'You’ll see the price before you pay.'}</Notice>;
  const m = (cents: number) => money(cents, quote.currency);
  const name = (plan: string, seats: number) => `${NAMES[plan] ?? plan} (${devicesLabel(seats)})`;
  if (quote.change === 'none') return <Notice tone="info">This is your current plan.</Notice>;
  if (quote.change === 'downgrade') {
    return (
      <Notice tone="info">
        {`Nothing to pay now. You keep ${name(quote.current.plan, quote.current.seats)} until ${dateText(quote.periodEnd)}, then ${name(quote.plan, quote.seats)} renews at ${m(quote.priceCents)} every ${quote.periodDays} days.`}
      </Notice>
    );
  }
  const row = (label: string, value: string, color?: string, bold = false) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <T size={bold ? 16 : 14} weight={bold ? '800' : '500'} color={color} style={{ flex: 1 }}>{label}</T>
      <T size={bold ? 16 : 14} weight={bold ? '800' : '600'} color={color}>{value}</T>
    </View>
  );
  return (
    <Card>
      <T weight="800" size={16}>Upgrade now, pay only for the days left</T>
      <T size={13} muted>{`${days(quote.daysLeft)} left in this ${quote.periodDays}-day period (until ${dateText(quote.periodEnd)}).`}</T>
      {quote.amountCents > 0 ? (
        <View style={{ gap: 6, marginTop: space.xs }}>
          {row(`${name(quote.plan, quote.seats)} for ${days(quote.daysLeft)}`, m(quote.newPlanCents))}
          {row(`Unused ${NAMES[quote.current.plan] ?? quote.current.plan} (${days(quote.daysLeft)})`, `−${m(quote.creditCents)}`, c.success)}
          <View style={{ height: 1, backgroundColor: c.border, marginVertical: 2 }} />
          {row('Pay now', m(quote.amountCents), undefined, true)}
        </View>
      ) : (
        <T weight="700">{`Nothing to pay now: the difference is under ${m(50)}.`}</T>
      )}
      <T size={13} muted>{`Your renewal date stays ${dateText(quote.periodEnd)}; from then on it’s ${m(quote.priceCents)} every ${quote.periodDays} days.`}</T>
    </Card>
  );
}
