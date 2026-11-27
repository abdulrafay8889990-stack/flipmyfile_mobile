import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { api, ApiError, type Device } from './api';
import { evaluate, freshState, type Status, type Stored } from './state';

const STATE_KEY = 'fmf.licence';
const TOKEN_KEY = 'fmf.token';
const DEVICE_KEY = 'fmf.device';
/** Re-check the plan on returning to the app at most this often. */
const RECHECK_MS = 60_000;

interface Licence {
  ready: boolean;
  status: Status;
  customer?: { name: string; email: string };
  signedIn: boolean;
  /** True while a sign-in or check is running. */
  busy: boolean;
  signIn(email: string, password: string): Promise<void>;
  /** Start a session from a token the server just issued (sign-up, password reset or change). */
  startSession(token: string, customer: { name: string; email: string }): Promise<void>;
  signOut(): Promise<void>;
  /** The account session token, for the account screens (null when signed out). */
  token: string | null;
  /** Ask the server now; returns an error message when it couldn't be reached. */
  refresh(): Promise<string | undefined>;
  /** For online tools: this phone's id for the free allowance, and the sign-in token (plan = unlimited). */
  auth(): Promise<{ clientId: string; token: string | null }>;
}

const LicenceContext = createContext<Licence | null>(null);

async function readState(): Promise<Stored | undefined> {
  const raw = await SecureStore.getItemAsync(STATE_KEY);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as Stored;
  } catch {
    return undefined;
  }
}
const writeState = (s: Stored) => SecureStore.setItemAsync(STATE_KEY, JSON.stringify(s));

/** A stable id for this phone: Android ID, the iOS vendor id, or a random one kept in the keychain. */
/** The X-Client-Id the job API counts free files by: a hash of the device id (never the id itself). */
async function clientIdFor(dev: Device): Promise<string> {
  const hex = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `flipmyfile-client:${dev.deviceId}`);
  return `m-${hex.slice(0, 40)}`;
}

async function deviceIdentity(): Promise<Device> {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  let id: string | null = null;
  try {
    id = platform === 'android' ? Application.getAndroidId() : await Application.getIosIdForVendorAsync();
  } catch {
    id = null;
  }
  if (!id) {
    id = await SecureStore.getItemAsync(DEVICE_KEY);
    if (!id) {
      id = Crypto.randomUUID();
      await SecureStore.setItemAsync(DEVICE_KEY, id);
    }
  }
  return { deviceId: id, platform };
}

export function LicenceProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Stored>(() => freshState(Date.now()));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const device = useRef<Device | null>(null);
  const lastCheck = useRef(0);

  const save = useCallback(async (next: Stored) => {
    setStored(next);
    await writeState(next);
  }, []);

  const check = useCallback(
    async (current: Stored, tok: string | null): Promise<Stored> => {
      let next = current;
      const dev = device.current ?? (device.current = await deviceIdentity());
      if (next.serverTrialStart === undefined) {
        const { trialStartedAt } = await api.trial(dev);
        next = { ...next, serverTrialStart: Date.parse(trialStartedAt) };
      }
      if (tok) {
        try {
          const e = await api.entitlement(tok, dev);
          next = { ...next, entitlement: { active: e.active, via: e.via, plan: e.plan, accessUntil: e.accessUntil, checkedAt: e.checkedAt }, customer: e.customer };
        } catch (err) {
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            // Signed out elsewhere, password changed, or the account was suspended.
            await SecureStore.deleteItemAsync(TOKEN_KEY);
            setToken(null);
            next = { ...next, entitlement: undefined, customer: undefined };
          } else throw err;
        }
      }
      lastCheck.current = Date.now();
      return next;
    },
    [],
  );

  // Load what is stored, then check with the server in the background.
  useEffect(() => {
    let alive = true;
    (async () => {
      const loaded = (await readState()) ?? freshState(Date.now());
      const tok = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!alive) return;
      setToken(tok);
      const { next } = evaluate(loaded, Date.now());
      await save(next);
      setReady(true);
      try {
        const checked = await check(next, tok);
        if (alive) await save(evaluate(checked, Date.now()).next);
      } catch {
        // Offline: the stored state decides until the next check.
      }
    })();
    return () => {
      alive = false;
    };
  }, [check, save]);

  // Back in the app: re-evaluate the clock, and re-check the plan now and then.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setNow(Date.now());
      if (Date.now() - lastCheck.current < RECHECK_MS) return;
      void (async () => {
        try {
          const latest = (await readState()) ?? stored;
          await save(evaluate(await check(latest, token), Date.now()).next);
        } catch {
          /* offline */
        }
      })();
    });
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      sub.remove();
      clearInterval(tick);
    };
  }, [check, save, stored, token]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setBusy(true);
      try {
        const session = await api.login(email.trim(), password);
        await SecureStore.setItemAsync(TOKEN_KEY, session.token);
        setToken(session.token);
        const checked = await check({ ...stored, customer: session.customer }, session.token);
        await save(evaluate(checked, Date.now()).next);
      } finally {
        setBusy(false);
      }
    },
    [check, save, stored],
  );

  const startSession = useCallback(
    async (tok: string, cust: { name: string; email: string }) => {
      await SecureStore.setItemAsync(TOKEN_KEY, tok);
      setToken(tok);
      try {
        const checked = await check({ ...stored, customer: cust }, tok);
        await save(evaluate(checked, Date.now()).next);
      } catch {
        await save({ ...stored, customer: cust });
      }
    },
    [check, save, stored],
  );

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
    await save({ ...stored, entitlement: undefined, customer: undefined });
  }, [save, stored]);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      await save(evaluate(await check(stored, token), Date.now()).next);
      return undefined;
    } catch (err) {
      return err instanceof Error ? err.message : 'Couldn’t reach FlipMyFile. Try again when you’re online.';
    } finally {
      setBusy(false);
    }
  }, [check, save, stored, token]);

  const auth = useCallback(async () => {
    const dev = device.current ?? (device.current = await deviceIdentity());
    return { clientId: await clientIdFor(dev), token };
  }, [token]);

  const value = useMemo<Licence>(() => {
    const { status } = evaluate(stored, now);
    return { ready, status, customer: stored.customer, signedIn: Boolean(token), busy, signIn, startSession, signOut, token, refresh, auth };
  }, [stored, now, ready, token, busy, signIn, startSession, signOut, refresh, auth]);

  return <LicenceContext.Provider value={value}>{children}</LicenceContext.Provider>;
}

export function useLicence(): Licence {
  const value = useContext(LicenceContext);
  if (!value) throw new Error('useLicence outside LicenceProvider');
  return value;
}
