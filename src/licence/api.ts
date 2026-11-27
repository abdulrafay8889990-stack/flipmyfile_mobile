import { API_URL } from '../config';
import type { Entitlement } from './state';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function call<T>(path: string, body: unknown, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError('offline', 'No internet connection. Try again when you’re online.', 0);
  }
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (res.ok && json?.ok && json.data !== undefined) return json.data;
  throw new ApiError(json?.error?.code ?? 'request_failed', json?.error?.message ?? `The server answered ${res.status}.`, res.status);
}

export interface Device {
  deviceId: string;
  platform: 'android' | 'ios';
}

export const api = {
  /** The first-seen date of this phone (keeps the trial across reinstalls). */
  trial: (device: Device) => call<{ trialStartedAt: string }>('/api/mobile/trial', device),
  login: (email: string, password: string) =>
    call<{ token: string; customer: { name: string; email: string } }>('/api/account/login', { email, password }),
  entitlement: async (token: string, device: Device): Promise<Entitlement & { customer: { name: string; email: string } }> => {
    const d = await call<{ active: boolean; via: 'plan' | 'team' | null; plan: string | null; accessUntil: string | null; checkedAt: string; customer: { name: string; email: string } }>(
      '/api/mobile/entitlement',
      device,
      token,
    );
    // Our own clock, not the server's: the offline grace is measured on this phone.
    return { active: d.active, via: d.via, plan: d.plan, accessUntil: d.accessUntil, checkedAt: Date.now(), customer: d.customer };
  },
};
