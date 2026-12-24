/**
 * The FlipMyFile account API (the website's backend/src/routes/billing.routes.ts): accounts,
 * plans and payments, the team. Same endpoints and rules as the website's account dashboard.
 */
import * as WebBrowser from 'expo-web-browser';
import { API_URL } from '@/config';
import { ApiError } from '@/licence/api';
import { COUNTRIES } from './countries';

export type PlanId = 'BASIC' | 'PRO' | 'CUSTOM';

export interface Customer {
  id: number;
  name: string;
  email: string;
  /** Proven by the emailed 6-digit code (or an emailed link). Older servers leave it out. */
  emailVerified?: boolean;
  createdAt: string;
}

/** Whether the account still has to enter the emailed code. */
export interface Verification {
  required: boolean;
  resendSeconds: number;
  codeMinutes: number;
  codeSent?: boolean;
}

export interface Subscription {
  id: number;
  plan: PlanId;
  planName: string;
  seats: number;
  priceCents: number;
  currency: string;
  status: 'active' | 'past_due' | 'expired';
  periodStart: string | null;
  periodEnd: string | null;
  accessUntil: string | null;
  autoRenew: boolean;
  chargesAutomatically: boolean;
  card: { masked: string; brand: string | null; expiry: string | null } | null;
  pendingPlan: PlanId | null;
  pendingSeats: number | null;
  canPayNow: boolean;
}

export interface Agent {
  id: number;
  name: string;
  email: string;
  status: 'active' | 'blocked';
  productKey: string | null;
  pc: { machineId: string; activatedAt: string; lastSeenAt: string | null } | null;
  createdAt: string;
}

export interface Payment {
  id: number;
  receiptNo: string;
  kind: 'initial' | 'renewal' | 'upgrade';
  status: 'started' | 'paid' | 'failed' | 'refunded';
  amountCents: number;
  currency: string;
  plan: PlanId;
  seats: number;
  failureMessage: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface Me {
  customer: Customer;
  subscription: Subscription | null;
  agents: Agent[];
  payments: Payment[];
  paymentsEnabled: boolean;
  emailEnabled: boolean;
  verification?: Verification;
}

export interface Plan {
  id: PlanId;
  name: string;
  seats: number | null;
  priceCents: number | null;
  tagline: string;
  features: string[];
}

export interface PlansInfo {
  plans: Plan[];
  custom: { perSeatCents: number; minSeats: number; maxSeats: number };
  periodDays: number;
  graceDays: number;
  currency: string;
  chargeCurrency: string;
  fxRate: number;
  paymentsEnabled: boolean;
  autoCharge: boolean;
  /** The payment methods offered, in display order (older servers: card only). */
  methods?: PaymentMethod[];
}

export type PaymentMethod = 'card' | 'paypal' | 'paypal_card' | 'myfatoorah';

export const METHOD_INFO: Record<PaymentMethod, { label: string; hint: string; provider: string }> = {
  card: { label: 'Card', hint: 'Visa or Mastercard', provider: 'Network International' },
  paypal: { label: 'PayPal', hint: 'Pay with your PayPal account', provider: 'PayPal' },
  paypal_card: { label: 'Card via PayPal', hint: 'Debit or credit card, no PayPal account needed', provider: 'PayPal' },
  myfatoorah: { label: 'MyFatoorah', hint: 'KNET, mada, Apple Pay and cards', provider: 'MyFatoorah' },
};

export const methodsOf = (info: PlansInfo | null): PaymentMethod[] => info?.methods ?? (info?.paymentsEnabled ? ['card'] : []);

export interface BillingAddress {
  firstName: string;
  lastName: string;
  address1: string;
  city: string;
  countryCode: string;
}

export interface Session {
  token: string;
  customer: Customer;
  verification?: Verification;
}

interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string; fields?: Record<string, string> };
}

/** An API error with the per-field messages of a validation error. */
export class FieldError extends ApiError {
  constructor(
    code: string,
    message: string,
    status: number,
    readonly fields: Record<string, string>,
  ) {
    super(code, message, status);
  }
}

async function request<T>(method: string, path: string, body?: unknown, token?: string | null): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('offline', 'No internet connection. Try again when you’re online.', 0);
  }
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (res.ok && json?.ok && json.data !== undefined) return json.data;
  const err = json?.error;
  if (err?.fields && Object.keys(err.fields).length) throw new FieldError(err.code, err.message, res.status, err.fields);
  throw new ApiError(err?.code ?? 'request_failed', err?.message ?? `The server answered ${res.status}.`, res.status);
}

export const account = {
  signup: (name: string, email: string, password: string) => request<Session>('POST', '/account/signup', { name, email, password }),
  login: (email: string, password: string) => request<Session>('POST', '/account/login', { email, password }),
  forgot: (email: string) => request<{ sent: boolean; emailConfigured: boolean; codeMinutes?: number; resendSeconds?: number }>('POST', '/account/password/forgot', { email }),
  reset: (resetToken: string, password: string) => request<Session>('POST', '/account/password/reset', { token: resetToken, password }),
  resetWithCode: (email: string, code: string, password: string) => request<Session>('POST', '/account/password/reset', { email, code, password }),

  me: (token: string) => request<Me>('GET', '/account/me', undefined, token),
  sendCode: (token: string) => request<Verification & { sentTo: string }>('POST', '/account/email/code', {}, token),
  verifyEmail: (token: string, code: string) => request<{ customer: Customer; verification: Verification }>('POST', '/account/email/verify', { code }, token),
  update: (token: string, patch: { name?: string; email?: string; currentPassword?: string; newPassword?: string }) =>
    request<{ customer: Customer; token?: string; verification?: Verification }>('PATCH', '/account/me', patch, token),
  logoutAll: (token: string) => request<{ signedOut: boolean }>('POST', '/account/logout-all', {}, token),
  remove: (token: string, password: string) => request<{ deleted: boolean }>('DELETE', '/account/me', { password }, token),

  plans: () => request<PlansInfo>('GET', '/billing/plans'),
  checkout: (token: string, input: { plan: PlanId; seats?: number; billing: BillingAddress; method?: PaymentMethod }) =>
    request<{ payUrl: string }>('POST', '/billing/checkout', { ...input, acceptTerms: true, returnTo: 'app' }, token),
  payNow: (token: string, billing: BillingAddress, method?: PaymentMethod) => request<{ payUrl: string }>('POST', '/billing/pay-now', { billing, method, returnTo: 'app' }, token),
  planQuote: (token: string, plan: PlanId, seats?: number) => request<PlanQuote>('POST', '/billing/plan-quote', { plan, seats }, token),
  changePlan: (token: string, input: { plan: PlanId; seats?: number; billing?: BillingAddress; method?: PaymentMethod }) =>
    request<{ applied: 'none' | 'at_renewal' | 'now' | 'payment'; payUrl?: string; amountCents?: number }>('POST', '/billing/change-plan', { ...input, returnTo: 'app' }, token),
  confirm: (token: string, ref: string) => request<{ payment: Payment; subscription: Subscription | null }>('POST', '/billing/confirm', { ref }, token),
  autoRenew: (token: string, on: boolean) => request<Subscription>('POST', '/billing/auto-renew', { on }, token),
  receipt: (token: string, id: number) => request<Payment & { customer: { name: string; email: string } }>('GET', `/billing/receipt/${id}`, undefined, token),

  addAgent: (token: string, name: string, email: string) => request<{ agent: Agent; emailed: boolean }>('POST', '/agents', { name, email }, token),
  blockAgent: (token: string, id: number, blocked: boolean) => request<Agent>('PATCH', `/agents/${id}`, { blocked }, token),
  freePc: (token: string, id: number) => request<Agent>('POST', `/agents/${id}/free-pc`, {}, token),
  reissue: (token: string, id: number) => request<{ agent: Agent; emailed: boolean }>('POST', `/agents/${id}/reissue`, {}, token),
  resend: (token: string, id: number) => request<{ emailed: boolean }>('POST', `/agents/${id}/resend`, {}, token),
  emailReceipt: (token: string, id: number) => request<{ to: string }>('POST', `/billing/receipt/${id}/email`, {}, token),
  removeAgent: (token: string, id: number) => request<{ deleted: boolean }>('DELETE', `/agents/${id}`, undefined, token),
};

export type PayOutcome = { kind: 'paid'; payment: Payment } | { kind: 'failed'; message: string } | { kind: 'cancelled' } | { kind: 'pending' };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Open the hosted payment page in an in-app browser session. The API's /billing/return/app page
 * sends the browser to flipmyfile://payment?ref=…, which closes the session and hands back the
 * order reference; the payment is then confirmed with the server (polling while the bank settles).
 */
export async function payInApp(token: string, payUrl: string): Promise<PayOutcome> {
  const result = await WebBrowser.openAuthSessionAsync(payUrl, 'flipmyfile://payment', { showInRecents: true });
  if (result.type !== 'success') return { kind: 'cancelled' };
  const params = new URL(result.url).searchParams;
  if (params.get('cancelled')) return { kind: 'cancelled' };
  const ref = params.get('ref');
  if (!ref) return { kind: 'pending' };
  for (let i = 0; i < 12; i++) {
    const { payment } = await account.confirm(token, ref);
    if (payment.status === 'paid') return { kind: 'paid', payment };
    if (payment.status === 'failed') return { kind: 'failed', message: payment.failureMessage ?? 'The payment was declined.' };
    await sleep(1500);
  }
  return { kind: 'pending' };
}

/** What a plan change costs, from the server (the same numbers it charges). */
export interface PlanQuote {
  change: 'upgrade' | 'downgrade' | 'none';
  plan: PlanId;
  seats: number;
  priceCents: number;
  current: { plan: PlanId; seats: number; priceCents: number };
  daysLeft: number;
  periodDays: number;
  periodEnd: string;
  newPlanCents: number;
  creditCents: number;
  amountCents: number;
  currency: string;
  startsAt: string;
}

export const money = (cents: number, currency = 'USD') =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);

export const dateText = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** Every country with its English name, A–Z (bundled: the phone's JS engine can't name regions). */
export function countries(): { code: string; name: string }[] {
  return COUNTRIES.map(([code, name]) => ({ code, name }));
}

/** The reset token inside a pasted link (…/account/reset?token=…), or the token itself. */
export function tokenFrom(text: string): string | null {
  const trimmed = text.trim();
  const m = /[?&]token=([^&\s]+)/.exec(trimmed);
  const token = m ? decodeURIComponent(m[1]!) : trimmed;
  return /^[\w.~-]{10,200}$/.test(token) ? token : null;
}
