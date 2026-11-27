jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

import * as WebBrowser from 'expo-web-browser';
import { account, FieldError, payInApp, tokenFrom } from '../account/api';

const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const open = WebBrowser.openAuthSessionAsync as jest.Mock;

beforeEach(() => {
  open.mockReset();
  global.fetch = jest.fn() as unknown as typeof fetch;
});

it('reads the reset token from a pasted link or the bare token', () => {
  expect(tokenFrom('https://flipmyfile.space/account/reset?token=abcDEF123_-xyz&welcome=1')).toBe('abcDEF123_-xyz');
  expect(tokenFrom('  abcDEF123_-xyz  ')).toBe('abcDEF123_-xyz');
  expect(tokenFrom('not a link')).toBeNull();
});

it('sends checkout with the app return and the bearer token', async () => {
  (global.fetch as jest.Mock).mockResolvedValueOnce(json(200, { ok: true, data: { payUrl: 'https://pay.example/x' } }));
  await account.checkout('tok', { plan: 'PRO', billing: { firstName: 'A', lastName: 'B', address1: '1 St', city: 'Dubai', countryCode: 'AE' } });
  const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
  expect(url).toMatch(/\/api\/billing\/checkout$/);
  expect(init.headers.Authorization).toBe('Bearer tok');
  expect(JSON.parse(init.body)).toMatchObject({ plan: 'PRO', acceptTerms: true, returnTo: 'app' });
});

it('turns validation errors into per-field messages', async () => {
  (global.fetch as jest.Mock).mockResolvedValueOnce(json(400, { ok: false, error: { code: 'validation_error', message: 'Check the form', fields: { 'billing.city': 'Enter your city' } } }));
  const err = await account.checkout('tok', { plan: 'BASIC', billing: { firstName: 'A', lastName: 'B', address1: '1 St', city: '', countryCode: 'AE' } }).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(FieldError);
  expect((err as FieldError).fields['billing.city']).toBe('Enter your city');
});

it('pays in an in-app browser session and confirms until paid', async () => {
  open.mockResolvedValueOnce({ type: 'success', url: 'flipmyfile://payment?ref=order-123' });
  (global.fetch as jest.Mock)
    .mockResolvedValueOnce(json(200, { ok: true, data: { payment: { status: 'started' }, subscription: null } }))
    .mockResolvedValueOnce(json(200, { ok: true, data: { payment: { status: 'paid', id: 1 }, subscription: { plan: 'PRO' } } }));
  const outcome = await payInApp('tok', 'https://pay.example/x');
  expect(open).toHaveBeenCalledWith('https://pay.example/x', 'flipmyfile://payment', expect.anything());
  expect(outcome.kind).toBe('paid');
  expect(JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body)).toEqual({ ref: 'order-123' });
}, 10_000);

it('reports a cancelled payment page', async () => {
  open.mockResolvedValueOnce({ type: 'success', url: 'flipmyfile://payment?cancelled=1' });
  expect((await payInApp('tok', 'https://pay.example/x')).kind).toBe('cancelled');
  open.mockResolvedValueOnce({ type: 'dismiss' });
  expect((await payInApp('tok', 'https://pay.example/x')).kind).toBe('cancelled');
});
